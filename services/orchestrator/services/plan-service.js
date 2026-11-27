/**
 * Contém os passos que validam uma ação e a aplicam no cluster, comuns ao '/plan' e ao '/apply'.
 *
 * Validar uma ação:
 *   1. ler os HPA do componente no cluster (o nome e os valores atuais; com dois para o mesmo Deployment, recusa);
 *   2. completar a ação (ex: no HPA, os valores não ditos ficam com os do HPA atual ou os de omissão);
 *   3. as regras de segurança ('guardrails-util', sem rede), com a ação completa e o que se leu do cluster;
 *   4. confirmar que o Deployment existe (no escalar, dá também as réplicas atuais);
 *   5. o manifesto, construído a partir da ação completa;
 *   6. o dry-run: o cluster valida a alteração sem a fazer.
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
const { checkAction, defaultHpaMinReplicas, defaultCpuPercent } = require('../utils/guardrails-util');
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

      const cluster = { hpa: hpas.value[0] ?? null };

      // 2. ação completa (no HPA, os valores não ditos ficam com os do HPA atual ou os de omissão)
      const fullAction = completeAction(action, cluster.hpa);

      // 3. regras de segurança
      const guardrails = checkAction(fullAction, cluster);
      if (!guardrails.allowed)
         return refuse(guardrails.reason);

      // 4. o Deployment tem de existir (no escalar, dá também as réplicas atuais)
      const currentReplicas = await KubernetesService.getReplicas(fullAction.component);
      if (currentReplicas.value === null)
         return refuse(`O componente '${fullAction.component}' não existe no cluster.`);

      // 5. manifesto
      const manifest = buildManifest(fullAction, cluster);

      // 6. dry-run (ou ensaio do apagar, no hpaOff): um erro do cluster aqui (ex: sem permissão ou manifesto inválido) recusa a ação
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
            ...getValues(fullAction, cluster.hpa, currentReplicas.value)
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
 * As outras ações ficam como estão.
 *
 * @param   Object  action  ação a completar (ex: { action: 'hpa', component: 'fleet', minReplicas: null, maxReplicas: 4, cpuPercent: null })
 * @param   Object  hpa     HPA atual do componente ({ name, minReplicas, maxReplicas, cpuPercent }), ou null
 * @return  Object: a ação completa
 */
function completeAction(action, hpa) {
   if (action?.action !== 'hpa')
      return action;

   return {
      ...action,
      minReplicas: action.minReplicas ?? hpa?.minReplicas ?? defaultHpaMinReplicas,
      maxReplicas: action.maxReplicas ?? hpa?.maxReplicas ?? null,
      cpuPercent: action.cpuPercent ?? hpa?.cpuPercent ?? defaultCpuPercent
   };
}


/**
 * Obter o valor atual e o novo de uma ação, para o plano mostrar o antes e o depois.
 *
 * @param   Object  action           ação completa
 * @param   Object  hpa              HPA atual do componente, ou null
 * @param   Number  currentReplicas  réplicas atuais do Deployment
 * @return  Object: { currentValue, newValue } (no escalar, números; no HPA, objetos, e o atual é null sem HPA;
 *          ao desativar o HPA, o atual é o HPA e o novo é null)
 */
function getValues(action, hpa, currentReplicas) {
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
   // desativar o HPA: apaga o HPA pelo nome; as outras ações aplicam o manifesto
   if (action.action === 'hpaOff')
      return KubernetesService.deleteHpa(manifest.metadata.name, dryRun);

   return KubernetesService.applyManifest(manifest, dryRun);
}
