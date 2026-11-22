/**
 * Contém os passos que validam uma ação e a aplicam no cluster, comuns ao '/plan' e ao '/apply'.
 *
 * Validar uma ação:
 *   1. as regras de segurança que só olham para a ação ('guardrails-util', sem rede);
 *   2. as regras que dependem do cluster (ex: um componente com HPA não se escala à mão);
 *   3. o valor atual no cluster (ex: as réplicas de agora), que também confirma que o objeto existe;
 *   4. o manifesto, construído a partir da ação;
 *   5. o dry-run: o cluster valida a alteração sem a fazer.
 *
 * O manifesto é sempre construído aqui, a partir da ação: um manifesto enviado pelo cliente nunca é usado.
 * Todas as funções devolvem um objeto { value }.
 *
 * @updatedAt  22-11-2026
 */


const KubernetesService = require('./kubernetes-service');
const ClusterRulesService = require('./cluster-rules-service');
const { checkAction } = require('../utils/guardrails-util');
const { buildManifest } = require('../utils/manifest-util');


module.exports = {
   /**
    * Validar uma ação com as regras de segurança e o dry-run, sem alterar nada no cluster.
    *
    * @param   Object  action  ação a validar (ex: { action: 'scale', component: 'fleet', replicas: 3 })
    * @return  Object: { value: { allowed: true, manifest, currentValue, newValue }, ou { allowed: false, reason } }
    */
   checkPlan: async (action) => {
      // 1. regras que só olham para a ação
      const guardrails = checkAction(action);
      if (!guardrails.allowed)
         return refuse(guardrails.reason);

      // 2. regras que dependem do cluster
      const clusterRules = await ClusterRulesService.checkClusterRules(action);
      if (!clusterRules.value.allowed)
         return refuse(clusterRules.value.reason);

      // 3. valor atual (se o Deployment não existir, não há nada para alterar)
      const currentReplicas = await KubernetesService.getReplicas(action.component);
      if (currentReplicas.value === null)
         return refuse(`O componente '${action.component}' não existe no cluster.`);

      // 4. manifesto
      const manifest = buildManifest(action);

      // 5. dry-run: um erro do cluster aqui (ex: sem permissão ou manifesto inválido) recusa a ação
      try {
         await KubernetesService.applyManifest(manifest, true);
      } catch (exception) {
         if (typeof exception.code !== 'number')
            throw exception;

         console.error(exception);
         return refuse('O cluster recusou a alteração no ensaio (dry-run).');
      }

      return {
         'value': {
            allowed: true,
            manifest: manifest,
            currentValue: currentReplicas.value,
            newValue: action.replicas
         }
      };
   },


   /**
    * Validar uma ação outra vez (o cluster pode ter mudado desde o plano) e, se for permitida, aplicá-la no cluster.
    *
    * @param   Object  action  ação a aplicar (a que veio no plano)
    * @return  Object: { value: { allowed: true, manifest, currentValue, newValue }, ou { allowed: false, reason } }
    */
   applyPlan: async (action) => {
      const plan = await module.exports.checkPlan(action);
      if (!plan.value.allowed)
         return plan;

      await KubernetesService.applyManifest(plan.value.manifest, false);

      return plan;
   }
};


/**
 * Criar o resultado de uma ação recusada.
 *
 * @param   String  reason  motivo da recusa, para o administrador
 * @return  Object: { value: { allowed: false, reason } }
 */
function refuse(reason) {
   return { 'value': { allowed: false, reason: reason } };
}
