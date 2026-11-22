/**
 * Contém as regras de segurança (guardrails) que uma ação tem de cumprir antes de ser aplicada no cluster.
 *
 * As regras são verificadas aqui e não pelo modelo de linguagem:
 * uma resposta errada do modelo (ou uma ação alterada pelo caminho, no 'apply') nunca chega ao cluster.
 *
 * Formato de uma ação: { action: 'scale', component: 'fleet', replicas: 4 }.
 * O namespace não faz parte da ação: o Orquestrador usa sempre o seu, da configuração.
 *
 * @updatedAt  21-11-2026
 */


// máximo de réplicas de um componente (configurável no Helm Chart)
const maxReplicas = Number(process.env.MAX_REPLICAS);

// sem um máximo válido, o Orquestrador não arranca (sem ele, não havia limite às réplicas)
if (!Number.isInteger(maxReplicas) || maxReplicas < 1)
   throw new Error('Falta no \'.env\' o número máximo de réplicas de um componente (MAX_REPLICAS).');

// mínimo de réplicas: fixo, porque zero réplicas era desligar o componente, e o Orquestrador nunca desliga nada
const minReplicas = 1;

// componentes que o Orquestrador pode alterar, pelo nome do Deployment
// (fixos no código: nunca o próprio Orquestrador, as bases de dados ou o Ollama)
const components = ['gateway', 'auth', 'fleet'];

// ações permitidas, com os campos que cada uma tem de ter (e só esses)
const actions = {
   scale: ['action', 'component', 'replicas']
};


module.exports = {
   maxReplicas,
   minReplicas,
   components,


   /**
    * Verificar se uma ação cumpre as regras de segurança.
    *
    * @param   Object  action  ação a verificar (ex: { action: 'scale', component: 'fleet', replicas: 4 })
    * @return  Object: { allowed: true }, ou { allowed: false, reason } com o motivo da recusa (para o administrador)
    */
   checkAction: (action) => {
      // o modelo de linguagem não reconheceu o pedido como uma das ações (ex: "apaga a frota")
      if (action?.action === 'unsupported')
         return refuse('O pedido não corresponde a nenhuma ação permitida.');

      // a ação tem de ser uma das permitidas
      if (!action || typeof action !== 'object' || Array.isArray(action) || !Object.hasOwn(actions, action.action))
         return refuse('A ação não é permitida.');

      // e ter só os campos esperados (um campo a mais pode ser uma tentativa de passar outra coisa)
      const expectedFields = actions[action.action];
      if (Object.keys(action).some(field => !expectedFields.includes(field)))
         return refuse('A ação tem campos inesperados.');

      // só os três componentes da aplicação
      if (!components.includes(action.component))
         return refuse('Só se podem alterar a API Gateway, a Autenticação e a Frota.');

      // o número de réplicas tem de ser um número inteiro dentro dos limites (não aceita texto, como "3")
      if (!Number.isInteger(action.replicas) || action.replicas < minReplicas || action.replicas > maxReplicas)
         return refuse(`O número de réplicas tem de estar entre ${minReplicas} e ${maxReplicas}.`);

      return { allowed: true };
   }
};


/**
 * Criar o resultado de uma ação recusada.
 *
 * @param   String  reason  motivo da recusa, para o administrador
 * @return  Object: { allowed: false, reason }
 */
function refuse(reason) {
   return { allowed: false, reason: reason };
}
