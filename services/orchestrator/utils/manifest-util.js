/**
 * Contém as funções que constroem o manifesto Kubernetes de uma ação.
 *
 * O manifesto é a descrição (em JSON) do objeto que vai ser criado, alterado ou apagado no cluster.
 * É construído aqui a partir da ação: o modelo de linguagem só escolhe a ação, nunca escreve o manifesto.
 *
 * Os manifestos só têm os campos que o Orquestrador gere (ex: no escalar, só as réplicas).
 * São aplicados com o 'server-side apply' do Kubernetes, que junta estes campos ao objeto que já existe.
 * O do HPA tem sempre todos os campos, porque a lista 'metrics' é substituída por inteiro.
 * O de desativar o HPA só identifica o HPA a apagar (sem 'spec'): não é aplicado, mostra no plano o HPA que vai ser apagado.
 * O de mudar recursos só tem os recursos do único container do Deployment, identificado pelo nome (lido do cluster).
 * O do LimitRange tem sempre os dois máximos (processador e memória), num LimitRange com um nome fixo.
 *
 * Só se constrói o manifesto de uma ação que já passou nas regras de segurança ('guardrails-util').
 *
 * @updatedAt  07-12-2026
 */


const { formatCpu, formatMemory } = require('./quantity-util');


// namespace da Orbi: o Orquestrador só altera objetos neste namespace
const namespace = process.env.KUBERNETES_NAMESPACE;

// sem o namespace, o Orquestrador não arranca
if (!namespace)
   throw new Error('Falta no \'.env\' o namespace da Orbi no Kubernetes (KUBERNETES_NAMESPACE).');

// nome do LimitRange que o Orquestrador cria e altera (só há um, para o namespace inteiro)
const limitRangeName = 'orbi-limits';


module.exports = {
   namespace,
   limitRangeName,


   /**
    * Construir o manifesto Kubernetes de uma ação.
    *
    * @param   Object  action   ação já validada (ex: { action: 'scale', component: 'fleet', replicas: 4 })
    * @param   Object  cluster  o que o 'plan-service' leu do cluster: { hpa, resources }
    *                            (o HPA do componente, ou null, e os recursos atuais com o nome do container)
    * @return  Object: manifesto do objeto a criar ou alterar, só com os campos que o Orquestrador gere
    */
   buildManifest: (action, cluster) => {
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

         // ação HPA: criar ou alterar ('hpa') e desativar ('hpaOff')
         // HPA: cria ou altera o escalamento automático do Deployment do componente
         // (com todos os campos, porque a lista 'metrics' é substituída por inteiro)
         case 'hpa':
            return {
               apiVersion: 'autoscaling/v2',
               kind: 'HorizontalPodAutoscaler',
               metadata: {
                  // se já houver um HPA para o Deployment (ex: o do Helm Chart), mantém-se o nome dele, senão o HPA novo fica com o nome do componente
                  name: cluster.hpa?.name ?? action.component,
                  namespace: namespace
               },
               spec: {
                  scaleTargetRef: {
                     apiVersion: 'apps/v1',
                     kind: 'Deployment',
                     name: action.component
                  },
                  minReplicas: action.minReplicas,
                  maxReplicas: action.maxReplicas,
                  metrics: [{
                     type: 'Resource',
                     resource: {
                        name: 'cpu',
                        target: {
                           type: 'Utilization',
                           averageUtilization: action.cpuPercent
                        }
                     }
                  }]
               }
            };

         // desativar o HPA: só a identificação do HPA a apagar (o que já aponta para o Deployment)
         case 'hpaOff':
            return {
               apiVersion: 'autoscaling/v2',
               kind: 'HorizontalPodAutoscaler',
               metadata: {
                  name: cluster.hpa.name,
                  namespace: namespace
               }
            };

         // mudar recursos: o reservado (requests) e o máximo (limits) do único container do Deployment
         // (a lista 'containers' junta-se pelo nome, por isso o container tem o nome do que já existe;
         // mudar o molde dos pods faz o Kubernetes trocar os pods, um de cada vez)
         case 'resources':
            return {
               apiVersion: 'apps/v1',
               kind: 'Deployment',
               metadata: {
                  name: action.component,
                  namespace: namespace
               },
               spec: {
                  template: {
                     spec: {
                        containers: [{
                           name: cluster.resources.container,
                           resources: {
                              requests: {
                                 cpu: formatCpu(action.cpuRequest),
                                 memory: formatMemory(action.memoryRequest)
                              },
                              limits: {
                                 cpu: formatCpu(action.cpuLimit),
                                 memory: formatMemory(action.memoryLimit)
                              }
                           }
                        }]
                     }
                  }
               }
            };

         // LimitRange: o máximo de processador e de memória de cada container do namespace
         // (o Kubernetes recusa criar um pod com um container acima destes máximos)
         case 'limitRange':
            return {
               apiVersion: 'v1',
               kind: 'LimitRange',
               metadata: {
                  name: limitRangeName,
                  namespace: namespace
               },
               spec: {
                  limits: [{
                     type: 'Container',
                     max: {
                        cpu: formatCpu(action.cpuLimit),
                        memory: formatMemory(action.memoryLimit)
                     }
                  }]
               }
            };

         // não deve acontecer: as regras de segurança só deixam passar as ações conhecidas
         default:
            throw new Error(`Não há manifesto para a ação '${action.action}'.`);
      }
   }
};
