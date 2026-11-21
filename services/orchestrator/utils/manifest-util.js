/**
 * Contém as funções que constroem o manifesto Kubernetes de uma ação.
 *
 * O manifesto é a descrição (em JSON) do objeto que vai ser criado ou alterado no cluster.
 * É construído aqui a partir da ação: o modelo de linguagem só escolhe a ação, nunca escreve o manifesto.
 *
 * Os manifestos são parciais: só têm os campos que a ação altera.
 * São aplicados com o 'server-side apply' do Kubernetes, que junta estes campos ao objeto que já existe.
 *
 * Só se constrói o manifesto de uma ação que já passou nas regras de segurança ('guardrails-util').
 *
 * @updatedAt  21-11-2026
 */


// namespace da Orbi: o Orquestrador só altera objetos neste namespace
const namespace = process.env.KUBERNETES_NAMESPACE;

// sem o namespace, o Orquestrador não arranca
if (!namespace)
   throw new Error('Falta no \'.env\' o namespace da Orbi no Kubernetes (KUBERNETES_NAMESPACE).');


module.exports = {
   namespace,


   /**
    * Construir o manifesto Kubernetes de uma ação.
    *
    * @param   Object  action  ação já validada (ex: { action: 'scale', component: 'fleet', replicas: 4 })
    * @return  Object: manifesto parcial do objeto a alterar (apiVersion, kind, metadata e os campos alterados)
    */
   buildManifest: (action) => {
      switch (action.action) {
         // escalar: muda o número de réplicas do Deployment do componente
         case 'scale':
            return {
               apiVersion: 'apps/v1',
               kind: 'Deployment',
               metadata: {
                  name: action.component,
                  namespace: namespace
               },
               spec: {
                  replicas: action.replicas
               }
            };

         // não deve acontecer: as regras de segurança só deixam passar as ações conhecidas
         default:
            throw new Error(`Não há manifesto para a ação '${action.action}'.`);
      }
   }
};
