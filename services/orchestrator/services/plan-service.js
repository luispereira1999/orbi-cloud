/**
 * Contém os passos que validam uma ação e a aplicam no cluster, comuns ao '/plan' e ao '/apply'.
 *
 * Validar uma ação:
 *   1. ler os HPA do componente no cluster (o nome e os valores atuais; com dois para o mesmo Deployment, recusa);
 *   2. ler o Deployment do componente (as réplicas e os recursos de cada container);
 *   3. confirmar que o Deployment existe (só para os três componentes: os outros são recusados pelas regras de segurança);
 *   4. nos recursos, confirmar que o Deployment só tem um container (com mais, não se sabe qual alterar);
 *   5. completar a ação (no HPA, os valores não ditos ficam com os do HPA atual ou os de omissão;
 *      nos recursos, com os recursos atuais do Deployment);
 *   6. as regras de segurança ('guardrails-util', sem rede), com a ação completa e o que se leu do cluster;
 *   7. o manifesto, construído a partir da ação completa;
 *   8. o dry-run: o cluster valida a alteração sem a fazer.
 *
 * Aplicar uma ação é enviar o manifesto com o 'server-side apply', exceto ao desativar o HPA, em que se apaga o HPA.
 *
 * O plano devolve a ação completa (ex: no HPA, com os valores não ditos preenchidos): é essa que o '/apply' recebe de volta.
 * O manifesto é sempre construído aqui, a partir da ação: um manifesto enviado pelo cliente nunca é usado.
 * Todas as funções devolvem um objeto { value }.
 *
 * @updatedAt  27-11-2026
 */


const KubernetesService = require('./kubernetes-service');
const { checkAction, components, defaultHpaMinReplicas, defaultCpuPercent } = require('../utils/guardrails-util');
const { buildManifest } = require('../utils/manifest-util');


module.exports = {
   /**
    * Validar uma ação com as regras de segurança e o dry-run, sem alterar nada no cluster.
    *
    * @param   Object  action  ação a validar (ex: { action: 'scale', component: 'fleet', replicas: 3 })
    * @return  Object: { value: { allowed: true, action, manifest, currentValue, newValue }, ou { allowed: false, reason } }
    */
   checkPlan: async (action) => {
      // 1. HPA do componente: dá o nome e os valores atuais (com dois para o mesmo Deployment, não se sabe qual alterar)
      const hpas = await KubernetesService.getHpas(action?.component);
      if (hpas.value.length > 1)
         return refuse(`O componente '${action.component}' tem mais do que um HPA: não se sabe qual alterar.`);

      // 2. Deployment do componente (as réplicas e os recursos de cada container)
      const deployment = await KubernetesService.getDeployment(action?.component);

      // 3. um dos três componentes tem de existir no cluster (os outros são recusados pelas regras de segurança, com o motivo certo)
      if (components.includes(action?.component) && deployment.value === null)
         return refuse(`O componente '${action.component}' não existe no cluster.`);

      // 4. nos recursos, com mais do que um container, não se sabe qual alterar
      const containers = deployment.value?.containers ?? [];
      if (action?.action === 'resources' && containers.length > 1)
         return refuse(`O componente '${action.component}' tem mais do que um container: não se sabe qual alterar.`);

      // o que se leu do cluster: o HPA e os recursos atuais, com o nome do único container
      const container = containers.length === 1 ? containers[0] : null;
      const cluster = {
         hpa: hpas.value[0] ?? null,
         resources: container && {
            container: container.name,
            cpuRequest: container.cpuRequest,
            cpuLimit: container.cpuLimit,
            memoryRequest: container.memoryRequest,
            memoryLimit: container.memoryLimit
         }
      };

      // 5. ação completa (os valores não ditos)
      const fullAction = completeAction(action, cluster);

      // 6. regras de segurança
      const guardrails = checkAction(fullAction, cluster);
      if (!guardrails.allowed)
         return refuse(guardrails.reason);

      // 7. manifesto
      const manifest = buildManifest(fullAction, cluster);

      // 8. dry-run (ou ensaio do apagar, no hpaOff): um erro do cluster aqui (ex: sem permissão ou manifesto inválido) recusa a ação
      try {
         await sendToCluster(fullAction, manifest, true);
      } catch (exception) {
         if (typeof exception.code !== 'number')
            throw exception;

         console.error(exception);
         return refuse('O cluster recusou a alteração no ensaio (dry-run).');
      }

      return {
         'value': {
            allowed: true,
            action: fullAction,
            manifest: manifest,
            ...getValues(fullAction, cluster, deployment.value.replicas)
         }
      };
   },


   /**
    * Validar uma ação outra vez (o cluster pode ter mudado desde o plano) e, se for permitida, aplicá-la no cluster.
    *
    * @param   Object  action  ação a aplicar (a que veio no plano)
    * @return  Object: { value: { allowed: true, action, manifest, currentValue, newValue }, ou { allowed: false, reason } }
    */
   applyPlan: async (action) => {
      const plan = await module.exports.checkPlan(action);
      if (!plan.value.allowed)
         return plan;

      await sendToCluster(plan.value.action, plan.value.manifest, false);

      return plan;
   }
};


/**
 * Completar uma ação com os valores que o administrador não disse.
 * No HPA, cada valor null fica com o do HPA atual, ou, sem HPA, com o de omissão (o máximo fica null: tem de ser dito).
 * Nos recursos, cada valor null fica com o atual do Deployment (ou null, se não estiver definido).
 * As outras ações ficam como estão.
 *
 * @param   Object  action   ação a completar (ex: { action: 'hpa', component: 'fleet', minReplicas: null, maxReplicas: 4, cpuPercent: null })
 * @param   Object  cluster  o que se leu do cluster: { hpa, resources }
 * @return  Object: a ação completa
 */
function completeAction(action, cluster) {
   switch (action?.action) {
      case 'hpa':
         return {
            ...action,
            minReplicas: action.minReplicas ?? cluster.hpa?.minReplicas ?? defaultHpaMinReplicas,
            maxReplicas: action.maxReplicas ?? cluster.hpa?.maxReplicas ?? null,
            cpuPercent: action.cpuPercent ?? cluster.hpa?.cpuPercent ?? defaultCpuPercent
         };

      case 'resources':
         return {
            ...action,
            cpuRequest: action.cpuRequest ?? cluster.resources?.cpuRequest ?? null,
            cpuLimit: action.cpuLimit ?? cluster.resources?.cpuLimit ?? null,
            memoryRequest: action.memoryRequest ?? cluster.resources?.memoryRequest ?? null,
            memoryLimit: action.memoryLimit ?? cluster.resources?.memoryLimit ?? null
         };

      default:
         return action;
   }
}


/**
 * Obter o valor atual e o novo de uma ação, para o plano mostrar o antes e o depois.
 *
 * @param   Object  action           ação completa
 * @param   Object  cluster          o que se leu do cluster: { hpa, resources }
 * @param   Number  currentReplicas  réplicas atuais do Deployment
 * @return  Object: { currentValue, newValue } (no escalar, números; no HPA, objetos, e o atual é null sem HPA;
 *          ao desativar o HPA, o atual é o HPA e o novo é null; nos recursos, objetos com os quatro valores)
 */
function getValues(action, cluster, currentReplicas) {
   const hpa = cluster.hpa;

   switch (action.action) {
      case 'hpa':
         return {
            currentValue: hpa ? { minReplicas: hpa.minReplicas, maxReplicas: hpa.maxReplicas, cpuPercent: hpa.cpuPercent } : null,
            newValue: { minReplicas: action.minReplicas, maxReplicas: action.maxReplicas, cpuPercent: action.cpuPercent }
         };

      // desativar o HPA: deixa de haver HPA
      case 'hpaOff':
         return {
            currentValue: { minReplicas: hpa.minReplicas, maxReplicas: hpa.maxReplicas, cpuPercent: hpa.cpuPercent },
            newValue: null
         };

      // mudar recursos: o processador (milésimos de núcleo) e a memória (MiB), reservados e máximos
      case 'resources':
         return {
            currentValue: {
               cpuRequest: cluster.resources.cpuRequest,
               cpuLimit: cluster.resources.cpuLimit,
               memoryRequest: cluster.resources.memoryRequest,
               memoryLimit: cluster.resources.memoryLimit
            },
            newValue: {
               cpuRequest: action.cpuRequest,
               cpuLimit: action.cpuLimit,
               memoryRequest: action.memoryRequest,
               memoryLimit: action.memoryLimit
            }
         };

      default:
         return { currentValue: currentReplicas, newValue: action.replicas };
   }
}


/**
 * Criar o resultado de uma ação recusada.
 *
 * @param   String  reason  motivo da recusa, para o administrador
 * @return  Object: { value: { allowed: false, reason } }
 */
function refuse(reason) {
   return { 'value': { allowed: false, reason: reason } };
}


/**
 * Enviar uma ação ao cluster: aplicar o manifesto ou, ao desativar o HPA, apagar o HPA.
 *
 * @param   Object   action    ação completa
 * @param   Object   manifest  manifesto da ação (no 'hpaOff', só a identificação do HPA)
 * @param   Boolean  dryRun    true para só validar, false para fazer a alteração
 * @return  Object: a resposta do cluster ({ value })
 */
function sendToCluster(action, manifest, dryRun) {
   // desativar o HPA: apaga o HPA pelo nome; as outras ações aplicam o manifesto, cada uma com o seu dono dos campos
   if (action.action === 'hpaOff')
      return KubernetesService.deleteHpa(manifest.metadata.name, dryRun);

   return KubernetesService.applyManifest(manifest, dryRun, action.action);
}
