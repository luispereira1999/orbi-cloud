/**
 * Contém as regras de segurança (guardrails) que uma ação tem de cumprir antes de ser aplicada no cluster.
 *
 * As regras são verificadas aqui e não pelo modelo de linguagem:
 * uma resposta errada do modelo (ou uma ação alterada pelo caminho, no 'apply') nunca chega ao cluster.
 *
 * Formato das ações:
 *   - escalar: { action: 'scale', component: 'fleet', replicas: 4 };
 *   - HPA: { action: 'hpa', component: 'gateway', minReplicas: 1, maxReplicas: 3, cpuPercent: 70 };
 *   - Desativar o HPA: { action: 'hpaOff', component: 'gateway' };
 *   - mudar recursos: { action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 }
 *     (processador em milésimos de núcleo e memória em MiB);
 *   - LimitRange: { action: 'limitRange', cpuLimit: 2000, memoryLimit: 4096 }
 *     (máximos de processador e de memória de cada container do namespace; não tem componente).
 * O namespace não faz parte da ação: o Orquestrador usa sempre o seu, da configuração.
 *
 * @updatedAt  15-12-2026
 */


const { parseCpu, parseMemory } = require('./quantity-util');


// ações permitidas, com os campos que cada uma tem de ter (e só esses)
const actions = {
   scale: ['action', 'component', 'replicas'],
   hpa: ['action', 'component', 'minReplicas', 'maxReplicas', 'cpuPercent'],
   hpaOff: ['action', 'component'],
   resources: ['action', 'component', 'cpuRequest', 'cpuLimit', 'memoryRequest', 'memoryLimit'],
   limitRange: ['action', 'cpuLimit', 'memoryLimit']
};

// componentes que o Orquestrador pode alterar, pelo nome do Deployment
// (fixos no código: nunca o próprio Orquestrador, as bases de dados ou o Ollama)
const components = ['gateway', 'auth', 'fleet'];

// nomes dos componentes para as mensagens ao administrador
const componentNames = {
   gateway: 'A API Gateway',
   auth: 'A Autenticação',
   fleet: 'A Frota'
};

// máximo de réplicas de um componente (configurável no Helm Chart)
const maxReplicas = Number(process.env.MAX_REPLICAS);

// sem um máximo válido, o Orquestrador não arranca (sem ele, não havia limite às réplicas)
if (!Number.isInteger(maxReplicas) || maxReplicas < 1)
   throw new Error('Falta no \'.env\' o número máximo de réplicas de um componente (MAX_REPLICAS).');

// mínimo de réplicas: fixo, porque zero réplicas era desligar o componente, e o Orquestrador nunca desliga nada
const minReplicas = 1;

// percentagem de processador do HPA, a partir da qual se acrescentam réplicas
// (abaixo de 10%, o HPA criava réplicas quase sem uso; acima de 90%, reagia tarde)
const minCpuPercent = 10;
const maxCpuPercent = 90;

// valores de um HPA novo, quando o administrador não os diz (o máximo tem de ser sempre dito)
const defaultHpaMinReplicas = 1;
const defaultCpuPercent = 70;

// mínimos dos recursos de um componente, fixos no código (abaixo disto, o componente ficava a reiniciar sem parar)
const minCpu = 10;      // milésimos de núcleo
const minMemory = 64;   // MiB

// máximos dos recursos de um componente (configuráveis no Helm Chart, no formato do Kubernetes: ex: '1' e '1Gi')
const maxCpu = parseCpu(process.env.MAX_CPU);   // milésimos de núcleo
const maxMemoryBytes = parseMemory(process.env.MAX_MEMORY);
const maxMemory = maxMemoryBytes === null ? null : Math.floor(maxMemoryBytes / 1024 ** 2);   // MiB

// sem máximos válidos, o Orquestrador não arranca (sem eles, não havia limite aos recursos)
if (maxCpu === null || maxCpu < minCpu)
   throw new Error('Falta no \'.env\' o máximo de processador de um componente, no formato do Kubernetes (MAX_CPU, ex: 1).');

if (maxMemory === null || maxMemory < minMemory)
   throw new Error('Falta no \'.env\' o máximo de memória de um componente, no formato do Kubernetes (MAX_MEMORY, ex: 1Gi).');

// mínimos dos máximos do LimitRange (configuráveis no Helm Chart: o maior limite que o Chart dá a um container, o do Ollama),
// para o LimitRange nunca impedir um container do Chart de voltar a arrancar
const limitRangeMinCpu = parseCpu(process.env.LIMIT_RANGE_MIN_CPU);   // milésimos de núcleo
const limitRangeMinMemoryBytes = parseMemory(process.env.LIMIT_RANGE_MIN_MEMORY);
const limitRangeMinMemory = limitRangeMinMemoryBytes === null ? null : Math.floor(limitRangeMinMemoryBytes / 1024 ** 2);   // MiB

// nunca abaixo dos máximos de um componente: senão, uma alteração de recursos aceite pelo Orquestrador era recusada pelo LimitRange
if (limitRangeMinCpu === null || limitRangeMinCpu < maxCpu)
   throw new Error('Falta no \'.env\' o mínimo de processador do LimitRange, no formato do Kubernetes e nunca abaixo do MAX_CPU (LIMIT_RANGE_MIN_CPU, ex: 2).');

if (limitRangeMinMemory === null || limitRangeMinMemory < maxMemory)
   throw new Error('Falta no \'.env\' o mínimo de memória do LimitRange, no formato do Kubernetes e nunca abaixo do MAX_MEMORY (LIMIT_RANGE_MIN_MEMORY, ex: 4Gi).');


module.exports = {
   components,
   maxReplicas,
   minReplicas,
   defaultHpaMinReplicas,
   defaultCpuPercent,
   limitRangeMinCpu,
   limitRangeMinMemory,


   /**
    * Verificar se uma ação cumpre as regras de segurança.
    *
    * @param   Object  action   ação a verificar, já completa (ex: { action: 'scale', component: 'fleet', replicas: 4 })
    * @param   Object  cluster  o que o 'plan-service' leu do cluster: { hpa, resources }
    *                            (o HPA do componente, ou null, e os recursos atuais do Deployment),
    *                            ou, no LimitRange, { limitRange } (os máximos do LimitRange atual, ou null)
    * @return  Object: { allowed: true }, ou { allowed: false, reason }
    */
   checkAction: (action, cluster) => {
      // o modelo de linguagem não reconheceu o pedido como uma das ações (ex: "apaga a frota")
      if (action?.action === 'unsupported')
         return refuse('O pedido não corresponde a nenhuma ação permitida.');

      // a ação tem de ser uma das permitidas
      if (!action || typeof action !== 'object' || Array.isArray(action) || !Object.hasOwn(actions, action.action))
         return refuse('A ação não é permitida.');

      // ter só os campos esperados (um campo a mais pode ser uma tentativa de passar outra coisa)
      const expectedFields = actions[action.action];
      if (Object.keys(action).some(field => !expectedFields.includes(field)))
         return refuse('A ação tem campos inesperados.');

      // só os três componentes da aplicação (o LimitRange vale para o namespace inteiro, por isso não tem componente)
      if (action.action !== 'limitRange' && !components.includes(action.component))
         return refuse('Só se podem alterar a API Gateway, a Autenticação e a Frota.');

      // regras de cada ação
      switch (action.action) {
         case 'scale':
            return checkScale(action, cluster);

         // ação HPA: criar ou alterar ('hpa') e desativar ('hpaOff')
         case 'hpa':
            return checkHpa(action);

         case 'hpaOff':
            return checkHpaOff(action, cluster);

         case 'resources':
            return checkResources(action, cluster);

         case 'limitRange':
            return checkLimitRange(action, cluster);

         // não deve acontecer: as ações sem regras próprias já foram recusadas acima
         default:
            return refuse('A ação não é permitida.');
      }
   }
};


/**
 * Verificar as regras da ação escalar.
 *
 * @param   Object  action   ação escalar (ex: { action: 'scale', component: 'fleet', replicas: 4 })
 * @param   Object  cluster  { hpa }: o HPA do componente, ou null
 * @return  Object: { allowed: true }, ou { allowed: false, reason }
 */
function checkScale(action, cluster) {
   // o número de réplicas tem de ser um número inteiro dentro dos limites (não aceita texto, como "3")
   if (!isIntegerBetween(action.replicas, minReplicas, maxReplicas))
      return refuse(`O número de réplicas tem de estar entre ${minReplicas} e ${maxReplicas}.`);

   // um componente com escalamento automático não se escala à mão, porque o HPA desfaria a alteração
   if (cluster.hpa)
      return refuse(`${componentNames[action.component]} tem escalamento automático (HPA). Altere o HPA em vez das réplicas.`);

   return { allowed: true };
}


/**
 * Verificar as regras da ação HPA (criar ou alterar o escalamento automático).
 * A ação já vem completa: o 'plan-service' preencheu os valores não ditos com os do HPA atual ou os de omissão.
 *
 * @param   Object  action  ação HPA (ex: { action: 'hpa', component: 'gateway', minReplicas: 1, maxReplicas: 3, cpuPercent: 70 })
 * @return  Object: { allowed: true }, ou { allowed: false, reason }
 */
function checkHpa(action) {
   // mínimo de réplicas dentro dos limites
   if (!isIntegerBetween(action.minReplicas, minReplicas, maxReplicas))
      return refuse(`O mínimo de réplicas tem de estar entre ${minReplicas} e ${maxReplicas}.`);

   // sem HPA, o máximo não tem valor de omissão: tem de ser dito pelo administrador
   if (action.maxReplicas === null)
      return refuse('Diga o número máximo de réplicas.');

   // máximo de réplicas dentro dos limites
   if (!isIntegerBetween(action.maxReplicas, minReplicas, maxReplicas))
      return refuse(`O máximo de réplicas tem de estar entre ${minReplicas} e ${maxReplicas}.`);

   // percentagem de processador dentro dos limites
   if (!isIntegerBetween(action.cpuPercent, minCpuPercent, maxCpuPercent))
      return refuse(`A percentagem de processador tem de estar entre ${minCpuPercent}% e ${maxCpuPercent}%.`);

   // o mínimo pode ser igual ao máximo (réplicas fixas), mas nunca maior
   if (action.minReplicas > action.maxReplicas)
      return refuse('O mínimo de réplicas não pode ser maior do que o máximo.');

   return { allowed: true };
}


/**
 * Verificar as regras da ação de desativar o HPA (apagar o escalamento automático).
 *
 * @param   Object  action   ação de desativar (ex: { action: 'hpaOff', component: 'gateway' })
 * @param   Object  cluster  { hpa }: o HPA do componente, ou null
 * @return  Object: { allowed: true }, ou { allowed: false, reason }
 */
function checkHpaOff(action, cluster) {
   // só se desativa o que existe
   if (!cluster.hpa)
      return refuse(`${componentNames[action.component]} não tem escalamento automático (HPA).`);

   return { allowed: true };
}


/**
 * Verificar as regras da ação de mudar os recursos (processador e memória, reservados e máximos).
 * A ação já vem completa: o 'plan-service' preencheu os valores não ditos com os atuais do Deployment.
 *
 * @param   Object  action   ação de mudar recursos (ex: { action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 })
 * @param   Object  cluster  { resources }: os recursos atuais do Deployment, nas mesmas unidades da ação
 * @return  Object: { allowed: true }, ou { allowed: false, reason }
 */
function checkResources(action, cluster) {
   // processador dentro dos limites (o reservado e o máximo)
   if (!isIntegerBetween(action.cpuRequest, minCpu, maxCpu) || !isIntegerBetween(action.cpuLimit, minCpu, maxCpu))
      return refuse(`O processador tem de estar entre ${minCpu}m e ${maxCpu}m (milésimos de núcleo).`);

   // memória dentro dos limites (a reservada e a máxima)
   if (!isIntegerBetween(action.memoryRequest, minMemory, maxMemory) || !isIntegerBetween(action.memoryLimit, minMemory, maxMemory))
      return refuse(`A memória tem de estar entre ${minMemory} MiB e ${maxMemory} MiB.`);

   // o reservado nunca acima do máximo
   if (action.cpuRequest > action.cpuLimit)
      return refuse('O processador reservado não pode ser maior do que o máximo.');

   if (action.memoryRequest > action.memoryLimit)
      return refuse('A memória reservada não pode ser maior do que a máxima.');

   // uma ação sem valores ditos (ou com os mesmos de agora) não muda nada
   const current = cluster.resources;
   if (['cpuRequest', 'cpuLimit', 'memoryRequest', 'memoryLimit'].every(field => action[field] === current?.[field]))
      return refuse('A ação não muda nenhum valor de processador ou de memória.');

   return { allowed: true };
}


/**
 * Verificar as regras da ação LimitRange (os máximos de processador e de memória de cada container do namespace).
 * A ação já vem completa: o 'plan-service' preencheu os valores não ditos com os do LimitRange atual ou com os mínimos.
 *
 * @param   Object  action   ação LimitRange (ex: { action: 'limitRange', cpuLimit: 2000, memoryLimit: 4096 })
 * @param   Object  cluster  { limitRange }: os máximos do LimitRange atual, ou null
 * @return  Object: { allowed: true }, ou { allowed: false, reason }
 */
function checkLimitRange(action, cluster) {
   // nunca abaixo do maior limite do Helm Chart (senão, o Ollama ou o MySQL não voltavam a arrancar)
   if (!Number.isInteger(action.cpuLimit) || action.cpuLimit < limitRangeMinCpu)
      return refuse(`O processador máximo de cada container não pode ficar abaixo de ${limitRangeMinCpu}m (milésimos de núcleo).`);

   if (!Number.isInteger(action.memoryLimit) || action.memoryLimit < limitRangeMinMemory)
      return refuse(`A memória máxima de cada container não pode ficar abaixo de ${limitRangeMinMemory} MiB.`);

   // uma ação com os mesmos valores do LimitRange atual não muda nada
   const current = cluster.limitRange;
   if (['cpuLimit', 'memoryLimit'].every(field => action[field] === current?.[field]))
      return refuse('A ação não muda nenhum valor do LimitRange.');

   return { allowed: true };
}


/**
 * Verificar se um valor é um número inteiro entre dois limites (inclusive).
 *
 * @param   Number  value  valor a verificar
 * @param   Number  min    limite mínimo
 * @param   Number  max    limite máximo
 * @return  Boolean: true se for um número inteiro entre min e max
 */
function isIntegerBetween(value, min, max) {
   return Number.isInteger(value) && value >= min && value <= max;
}


/**
 * Criar o resultado de uma ação recusada.
 *
 * @param   String  reason  motivo da recusa, para o administrador
 * @return  Object: { allowed: false, reason }
 */
function refuse(reason) {
   return { allowed: false, reason: reason };
}
