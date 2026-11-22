/**
 * Contém as regras de segurança que precisam de perguntar ao cluster como ele está.
 *
 * As regras que só olham para a ação ficam no 'guardrails-util' (sem rede).
 * Estas só se verificam depois dessas, numa ação que já passou nelas.
 *
 * @updatedAt  22-11-2026
 */


const KubernetesService = require('./kubernetes-service');


// nomes dos componentes para as mensagens ao administrador
const componentNames = {
   gateway: 'A API Gateway',
   auth: 'A Autenticação',
   fleet: 'A Frota'
};


module.exports = {
   /**
    * Verificar as regras que dependem do estado do cluster.
    * Escalar: um componente com escalamento automático (HPA) não se escala à mão, porque o HPA desfaria a alteração.
    *
    * @param   Object  action  ação que já passou nas regras do 'guardrails-util'
    * @return  Object: { value: { allowed: true }, ou { allowed: false, reason } com o motivo da recusa }
    */
   checkClusterRules: async (action) => {
      if (action.action === 'scale') {
         const hpa = await KubernetesService.hasHpa(action.component);

         if (hpa.value)
            return { 'value': { allowed: false, reason: `${componentNames[action.component]} tem escalamento automático (HPA). Altere o HPA em vez das réplicas.` } };
      }

      return { 'value': { allowed: true } };
   }
};
