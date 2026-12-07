/**
 * Contém as funções que pedem ao modelo de linguagem (Ollama) para interpretar as instruções do administrador.
 *
 * Usa a API do Ollama compatível com a da OpenAI ('/v1/chat/completions'):
 * trocar de modelo, ou passar para um serviço na cloud com a mesma API, é só mudar a configuração.
 * Todas as funções devolvem um objeto { value }.
 *
 * Erros (pelo 'name'), para o controller escolher a resposta:
 *   - 'TimeoutError': o modelo não respondeu dentro do tempo limite;
 *   - 'ModelUnavailableError': o Ollama está desligado ou respondeu com um erro (ex: o modelo não existe);
 *   - 'ModelResponseError': a resposta não é o JSON esperado.
 *
 * @updatedAt  07-12-2026
 */


const { systemPrompt, actionSchema } = require('../utils/prompt-util');


const ollamaUrl = process.env.OLLAMA_URL;
const ollamaModel = process.env.OLLAMA_MODEL;
const timeout = Number(process.env.OLLAMA_TIMEOUT_MS);

// sem o endereço e o modelo, o Orquestrador não arranca
if (!ollamaUrl)
   throw new Error('Falta no \'.env\' o endereço do Ollama (OLLAMA_URL).');

if (!ollamaModel)
   throw new Error('Falta no \'.env\' o nome do modelo de linguagem (OLLAMA_MODEL).');

// sem um tempo máximo válido, o Orquestrador não arranca (com um valor inválido, os pedidos ao modelo falhavam todos)
if (!Number.isInteger(timeout) || timeout <= 0)
   throw new Error('Falta no \'.env\' o tempo máximo de espera pelo modelo de linguagem, em milissegundos (OLLAMA_TIMEOUT_MS).');


module.exports = {
   /**
    * Pedir ao modelo de linguagem para traduzir uma instrução em texto para uma ação.
    * A ação ainda não foi validada: tem de passar depois pelas regras de segurança.
    *
    * @param   String  instruction  instrução do administrador (ex: 'Escala a frota para 3 réplicas')
    * @return  Object: { value: ação, só com os campos da ação escolhida (ex: { action, component, replicas }) }
    */
   interpretInstruction: async (instruction) => {
      let response;

      try {
         response = await fetch(`${ollamaUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               model: ollamaModel,

               // sem variação: a mesma instrução dá sempre a mesma resposta
               temperature: 0,

               messages: [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: instruction }
               ],

               // obriga a resposta a seguir o esquema (o modelo não consegue escrever texto solto nem outros campos)
               response_format: {
                  type: 'json_schema',
                  json_schema: { name: 'action', strict: true, schema: actionSchema }
               }
            }),
            signal: AbortSignal.timeout(timeout)
         });
      } catch (exception) {
         if (exception.name === 'TimeoutError')
            throw exception;

         // ex: o Ollama está desligado (ECONNREFUSED)
         throw createError('ModelUnavailableError', `Não foi possível ligar ao Ollama: ${exception.cause?.code || exception.message}`);
      }

      // ex: o modelo não foi descarregado no Ollama (404)
      if (!response.ok)
         throw createError('ModelUnavailableError', `O Ollama respondeu ${response.status}.`);

      // obtém a resposta do modelo, só com os campos da ação escolhida (se não for o JSON esperado, lança 'ModelResponseError')
      return { 'value': parseAction(await response.json()) };
   }
};


/**
 * Ler a ação da resposta do modelo, só com os campos da ação escolhida.
 * Se a resposta não for o JSON esperado, lança um erro 'ModelResponseError'.
 *
 * @param   Object  body  corpo da resposta do Ollama (formato da OpenAI: { choices: [{ message: { content } }] })
 * @return  Object: ação, só com os campos da ação escolhida
 */
function parseAction(body) {
   const content = body?.choices?.[0]?.message?.content;
   let action;

   try {
      action = JSON.parse(content);
   } catch {
      throw createError('ModelResponseError', 'A resposta do modelo não é um JSON válido.');
   }

   if (!action || typeof action !== 'object' || typeof action.action !== 'string')
      throw createError('ModelResponseError', 'A resposta do modelo não tem o formato esperado.');

   // só os campos da ação escolhida (um campo a mais seria recusado pelas regras de segurança)
   switch (action.action) {
      case 'scale':
         return {
            action: action.action,
            component: action.component,
            replicas: action.replicas
         };

      case 'hpa':
         return {
            action: action.action,
            component: action.component,
            minReplicas: action.minReplicas,
            maxReplicas: action.maxReplicas,
            cpuPercent: action.cpuPercent
         };

      case 'hpaOff':
         return {
            action: action.action,
            component: action.component
         };

      case 'resources':
         return {
            action: action.action,
            component: action.component,
            cpuRequest: action.cpuRequest,
            cpuLimit: action.cpuLimit,
            memoryRequest: action.memoryRequest,
            memoryLimit: action.memoryLimit
         };

      // o LimitRange vale para o namespace inteiro: não tem componente
      case 'limitRange':
         return {
            action: action.action,
            cpuLimit: action.cpuLimit,
            memoryLimit: action.memoryLimit
         };

      // pedidos não reconhecidos ('unsupported'): basta a ação, que as regras de segurança recusam logo
      default:
         return {
            action: action.action,
            component: action.component
         };
   }
}


/**
 * Criar um erro com um nome próprio, para o controller saber que resposta dar.
 *
 * @param   String  name     nome do erro (ex: 'ModelUnavailableError')
 * @param   String  message  descrição do erro (só para os registos do serviço)
 * @return  Error: o erro criado
 */
function createError(name, message) {
   const error = new Error(message);
   error.name = name;

   return error;
}
