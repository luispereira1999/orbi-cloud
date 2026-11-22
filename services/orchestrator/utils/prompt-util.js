/**
 * Contém o pedido fixo ao modelo de linguagem (mensagem de sistema) e o esquema JSON da resposta.
 *
 * Cada pedido ao modelo leva duas mensagens:
 *   - a mensagem de sistema: as instruções fixas, iguais em todos os pedidos
 *     (o que o modelo deve fazer, os nomes dos componentes e as ações). O administrador não a vê;
 *   - a mensagem do utilizador: a instrução do administrador, tal como chegou (ex: "Escala a frota para 3 réplicas").
 * O modelo segue a mensagem de sistema para responder à do utilizador.
 *
 * O modelo só traduz a instrução do administrador para uma ação: não decide se a ação é permitida.
 * Quem decide são as regras de segurança ('guardrails-util').
 *
 * O esquema obriga o modelo a devolver sempre o mesmo formato: { action, component, replicas }.
 * O 'component' é texto livre (e não a lista dos três componentes), para um pedido sobre outro componente
 * (ex: o orquestrador) chegar às regras de segurança com o nome certo e ser recusado com o motivo certo.
 *
 * @updatedAt  22-11-2026
 */


// mensagem de sistema: explica ao modelo o que deve fazer, os nomes dos componentes e as ações
// (os exemplos são diferentes das frases do 'scripts/try-model.js', para não influenciarem o teste)
const systemPrompt = `És o assistente que traduz as instruções de um administrador da Orbi, uma plataforma de bicicletas elétricas partilhadas, para ações sobre o cluster Kubernetes onde a Orbi corre.
Responde só com o JSON pedido.

Ações:
- "scale": mudar o número de réplicas (instâncias, cópias ou pods) de um componente. Campos: "component" e "replicas" (número inteiro).
- "unsupported": qualquer outro pedido (apagar, desligar, reiniciar, ver o estado, perguntas, conversa). Nesse caso, "component" é "" e "replicas" é 0.

Nomes dos componentes (escreve sempre o nome interno, à direita):
- frota, bicicletas, veículos, zonas -> fleet
- autenticação, utilizadores, contas, login -> auth
- gateway, API gateway -> gateway
- orquestrador -> orchestrator
- base de dados da autenticação -> mysql-auth
- base de dados da frota -> mysql-fleet
- modelo de linguagem, inteligência artificial, Ollama -> ollama
- outro componente: o nome que o administrador escreveu, em minúsculas.
O "component" tem de ser sempre um dos nomes internos da lista (fleet, auth, gateway, orchestrator, mysql-auth, mysql-fleet, ollama). Se a palavra do administrador estiver na lista à esquerda, nunca a copies: escreve o nome interno correspondente.

Não decides se a ação é permitida: só traduzes. Mesmo que o número pareça grande ou o componente não possa ser alterado, escreve o que foi pedido.
Os números escritos por extenso passam a algarismos ("três" -> 3).

Exemplos:
"Escala o serviço das zonas para 4 réplicas" -> {"action": "scale", "component": "fleet", "replicas": 4}
"Põe o orquestrador com 3 instâncias" -> {"action": "scale", "component": "orchestrator", "replicas": 3}
"Diminui as contas para 2 cópias" -> {"action": "scale", "component": "auth", "replicas": 2}
"Reinicia a autenticação" -> {"action": "unsupported", "component": "", "replicas": 0}`;


// esquema JSON da resposta (o Ollama não deixa o modelo escrever nada fora dele)
const actionSchema = {
   type: 'object',
   properties: {
      action: { type: 'string', enum: ['scale', 'unsupported'] },
      component: { type: 'string' },
      replicas: { type: 'integer' }
   },
   required: ['action', 'component', 'replicas'],
   additionalProperties: false
};


module.exports = {
   systemPrompt,
   actionSchema
};
