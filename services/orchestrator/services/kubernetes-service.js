/**
 * Contém as funções que leem e alteram o cluster, com o cliente oficial do Kubernetes ('@kubernetes/client-node').
 *
 * Autenticação no cluster:
 *   - dentro de um pod, usa a ServiceAccount do Orquestrador (o Kubernetes põe a variável KUBERNETES_SERVICE_HOST em todos os pods);
 *   - fora do cluster (para programar), usa o '~/.kube/config', que o Minikube preenche.
 *
 * As alterações são enviadas com o 'server-side apply': o Kubernetes junta os campos do manifesto ao objeto que já existe.
 * O Orquestrador fica como dono desses campos (opção 'force'), mesmo que tenham sido postos pelo Helm.
 * Cada ação tem o seu nome de dono (gestor), ex: 'orbi-orchestrator-scale' e 'orbi-orchestrator-resources'.
 * Com um só nome, aplicar uma ação apagava os campos que outra ação tinha posto no mesmo objeto
 * (ex: escalar apagava o processador máximo posto ao mudar os recursos), porque o Kubernetes considera que
 * um gestor já não quer os campos que deixou de enviar.
 * A única coisa que o Orquestrador apaga é um HPA, para desativar o escalamento automático ('deleteHpa', que só sabe apagar HPA).
 *
 * Todas as funções devolvem um objeto { value }.
 * Erros: um erro do cluster tem o código HTTP em 'code' (ex: 403 sem permissão, 422 manifesto inválido);
 * se não for possível ligar ao cluster, lança um erro 'ClusterUnavailableError'.
 *
 * @updatedAt  07-12-2026
 */


const k8s = require('@kubernetes/client-node');
const { namespace, limitRangeName } = require('../utils/manifest-util');
const { parseCpu, parseMemory } = require('../utils/quantity-util');


// início do nome com que o Orquestrador fica registado como dono dos campos que altera (segue-se o nome da ação)
const fieldManagerPrefix = 'orbi-orchestrator';

// ligação ao cluster: dentro de um pod pela ServiceAccount, fora dele pelo '~/.kube/config'
const kubeConfig = new k8s.KubeConfig();

if (process.env.KUBERNETES_SERVICE_HOST)
   kubeConfig.loadFromCluster();
else
   kubeConfig.loadFromDefault();

const appsApi = kubeConfig.makeApiClient(k8s.AppsV1Api);
const autoscalingApi = kubeConfig.makeApiClient(k8s.AutoscalingV2Api);
const coreApi = kubeConfig.makeApiClient(k8s.CoreV1Api);
const objectApi = k8s.KubernetesObjectApi.makeApiClient(kubeConfig);


module.exports = {
   /**
    * Obter o Deployment de um componente: as réplicas e os recursos de cada container.
    * Uma só leitura serve todas as ações: confirma que o Deployment existe, dá as réplicas (escalar) e os recursos (mudar recursos).
    *
    * @param   String  component  nome do componente, igual ao do Deployment (ex: 'fleet')
    * @return  Object: { value: { replicas, containers: [{ name, cpuRequest, cpuLimit, memoryRequest, memoryLimit }] },
    *          ou null se o Deployment não existir } (processador em milésimos de núcleo e memória em MiB;
    *          um valor que não esteja definido, ou uma memória que não seja um número inteiro de MiB, vem a null)
    */
   getDeployment: async (component) => {
      try {
         const deployment = await callCluster(() => appsApi.readNamespacedDeployment({ name: component, namespace: namespace }));

         return {
            'value': {
               // sem o campo 'replicas', o Kubernetes usa uma réplica
               replicas: deployment.spec?.replicas ?? 1,
               containers: (deployment.spec?.template?.spec?.containers ?? []).map(container => ({
                  name: container.name,
                  cpuRequest: parseCpu(container.resources?.requests?.cpu),
                  cpuLimit: parseCpu(container.resources?.limits?.cpu),
                  memoryRequest: toMebibytes(parseMemory(container.resources?.requests?.memory)),
                  memoryLimit: toMebibytes(parseMemory(container.resources?.limits?.memory))
               }))
            }
         };
      } catch (exception) {
         if (exception.code === 404)
            return { 'value': null };

         throw exception;
      }
   },


   /**
    * Obter os HPA que apontam para o Deployment de um componente.
    * Vê para onde cada HPA aponta, e não o nome do HPA, para não depender de como o Helm Chart lhe chama.
    *
    * @param   String  component  nome do componente, igual ao do Deployment (ex: 'gateway')
    * @return  Object: { value: lista dos HPA, cada um { name, minReplicas, maxReplicas, cpuPercent } (vazia se não houver) }
    */
   getHpas: async (component) => {
      const list = await callCluster(() => autoscalingApi.listNamespacedHorizontalPodAutoscaler({ namespace: namespace }));

      const hpas = (list.items ?? [])
         .filter(hpa => hpa.spec?.scaleTargetRef?.kind === 'Deployment' && hpa.spec?.scaleTargetRef?.name === component)
         .map(hpa => ({
            name: hpa.metadata.name,
            // sem o campo 'minReplicas', o Kubernetes usa uma réplica
            minReplicas: hpa.spec.minReplicas ?? 1,
            maxReplicas: hpa.spec.maxReplicas,
            cpuPercent: getCpuPercent(hpa)
         }));

      return { 'value': hpas };
   },


   /**
    * Obter os máximos de processador e de memória de cada container do LimitRange do Orquestrador.
    *
    * @return  Object: { value: { cpuLimit, memoryLimit }, ou null se o LimitRange não existir }
    *          (processador em milésimos de núcleo e memória em MiB; um valor que não esteja definido vem a null)
    */
   getLimitRange: async () => {
      try {
         const limitRange = await callCluster(() => coreApi.readNamespacedLimitRange({ name: limitRangeName, namespace: namespace }));

         // os máximos de cada container (o LimitRange também pode ter limites de outros tipos, ex: 'Pod')
         const max = (limitRange.spec?.limits ?? []).find(limit => limit.type === 'Container')?.max;

         return {
            'value': {
               cpuLimit: parseCpu(max?.cpu),
               memoryLimit: toMebibytes(parseMemory(max?.memory))
            }
         };
      } catch (exception) {
         if (exception.code === 404)
            return { 'value': null };

         throw exception;
      }
   },


   /**
    * Enviar um manifesto ao cluster com o 'server-side apply'.
    * Com 'dryRun', o Kubernetes valida tudo (permissões, formato, objeto existente) sem alterar nada.
    *
    * @param   Object   manifest  manifesto parcial, construído pelo 'manifest-util'
    * @param   Boolean  dryRun    true para só validar, false para aplicar
    * @param   String   action    nome da ação (ex: 'scale'), que dá o nome do dono dos campos (ex: 'orbi-orchestrator-scale')
    * @return  Object: { value: o objeto como ficou (ou ficaria, no dry-run) no cluster }
    */
   applyManifest: async (manifest, dryRun, action) => {
      const result = await callCluster(() => objectApi.patch(
         manifest,
         undefined, // pretty: resposta formatada para pessoas (não é preciso)
         dryRun ? 'All' : undefined,
         `${fieldManagerPrefix}-${action}`, // um dono por ação, para uma ação não apagar os campos de outra
         true, // force: o Orquestrador fica como dono dos campos que altera
         k8s.PatchStrategy.ServerSideApply
      ));

      return { 'value': result };
   },


   /**
    * Apagar um HPA do namespace da Orbi (só o usa a ação de desativar o HPA).
    * Só sabe apagar HPA: mesmo com um erro noutra parte do código, nunca apaga outro tipo de objeto.
    * Com 'dryRun', o Kubernetes valida tudo (permissões e se o HPA existe) sem apagar nada.
    *
    * @param   String   name    nome do HPA (o que aponta para o Deployment do componente, ex: 'orbi-gateway')
    * @param   Boolean  dryRun  true para só validar, false para apagar
    * @return  Object: { value: a resposta do cluster }
    */
   deleteHpa: async (name, dryRun) => {
      const result = await callCluster(() => autoscalingApi.deleteNamespacedHorizontalPodAutoscaler({
         name: name,
         namespace: namespace,
         dryRun: dryRun ? 'All' : undefined
      }));

      return { 'value': result };
   }
};


/**
 * Fazer um pedido ao cluster e distinguir os erros:
 * um erro do cluster (com o código HTTP em 'code') passa como está,
 * e um erro de ligação (ex: o cluster está desligado) passa a 'ClusterUnavailableError'.
 *
 * @param   Function  request  função que faz o pedido (devolve uma Promise)
 * @return  Object: a resposta do cluster
 */
async function callCluster(request) {
   try {
      return await request();
   } catch (exception) {
      if (typeof exception.code === 'number')
         throw exception;

      const error = new Error(`Não foi possível ligar ao cluster: ${exception.cause?.code || exception.message}`);
      error.name = 'ClusterUnavailableError';

      throw error;
   }
}


/**
 * Passar uma memória de bytes a MiB (a unidade das ações).
 *
 * @param   Number  bytes  memória em bytes, ou null
 * @return  Number: memória em MiB, ou null se não for um número inteiro de MiB (ex: '500M'), para não a arredondar sem aviso
 */
function toMebibytes(bytes) {
   if (bytes === null)
      return null;

   const mebibytes = bytes / 1024 ** 2;

   return Number.isInteger(mebibytes) ? mebibytes : null;
}


/**
 * Obter a percentagem de processador de um HPA (a métrica 'cpu' do tipo 'Utilization').
 *
 * @param   Object  hpa  HPA lido do cluster
 * @return  Number: a percentagem, ou null se o HPA não usar o processador (ex: um HPA só com a memória)
 */
function getCpuPercent(hpa) {
   const cpu = (hpa.spec?.metrics ?? []).find(metric =>
      metric.type === 'Resource' && metric.resource?.name === 'cpu' && metric.resource?.target?.type === 'Utilization');

   return cpu?.resource.target.averageUtilization ?? null;
}