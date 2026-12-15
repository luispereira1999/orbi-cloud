/**
 * Contém as funções das rotas do Orquestrador: criar o plano de uma instrução e aplicá-lo.
 *
 * As duas rotas são sem estado: o plano não é guardado, e o '/apply' recebe a ação de volta e valida-a outra vez.
 * Só o administrador as pode usar (verificado nas rotas, com o 'checkRole').
 *
 * @updatedAt  27-11-2026
 */


const OllamaService = require('../services/ollama-service');
const PlanService = require('../services/plan-service');
const Validator = require('../utils/validator-util');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


// número máximo de caracteres de uma instrução
const instructionMaxCharacters = 500;


module.exports = {
   /**
    * Criar o plano de uma instrução em texto: o modelo traduz o texto numa ação, e a ação é validada sem alterar o cluster.
    * Uma ação recusada também é um plano (com 'allowed: false' e o motivo), por isso responde 200.
    *
    * @param   Request   request   pedido HTTP (corpo: { instruction })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   createPlan: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'CREATE_PLAN');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const instruction = String(request.body.instruction).trim();

      try {
         const action = await OllamaService.interpretInstruction(instruction);

         const plan = await PlanService.checkPlan(action.value);

         sendSuccessResponse(response, 200, 'Plano criado.', [{ instruction: instruction, action: action.value, ...plan.value }]);
      } catch (exception) {
         handleError(exception, response);
      }
   },


   /**
    * Aplicar a ação de um plano: volta a validá-la (o cluster pode ter mudado) e, se for permitida, aplica-a.
    * Só se usa a ação: o manifesto é construído outra vez, a partir dela.
    *
    * @param   Request   request   pedido HTTP (corpo: { action }; usa 'request.user' para os registos)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   applyPlan: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'APPLY_PLAN');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const action = request.body.action;

      try {
         const plan = await PlanService.applyPlan(action);
         if (!plan.value.allowed)
            return sendFailureResponse(response, 400, plan.value.reason);

         // cada alteração aplicada fica nos registos do serviço, com o administrador que a pediu
         console.log(`[orquestrador] Alteração aplicada pelo administrador ${request.user.id}: ${JSON.stringify(plan.value.action)} (${JSON.stringify(plan.value.currentValue)} -> ${JSON.stringify(plan.value.newValue)})`);

         sendSuccessResponse(response, 200, 'A alteração foi aplicada.', [{ action: action, ...plan.value }]);
      } catch (exception) {
         handleError(exception, response);
      }
   }
};


/**
 * Responder a um erro do modelo de linguagem, do cluster ou do servidor.
 *
 * @param   Error     exception  erro lançado
 * @param   Response  response   resposta HTTP
 * @return  void
 */
function handleError(exception, response) {
   console.error(exception);

   switch (exception.name) {
      case 'ModelUnavailableError':
         return sendFailureResponse(response, 503, 'O modelo de linguagem está indisponível.');

      case 'TimeoutError':
         return sendFailureResponse(response, 504, 'O modelo de linguagem demorou demasiado tempo a responder.');

      case 'ModelResponseError':
         return sendFailureResponse(response, 502, 'O modelo de linguagem devolveu uma resposta inválida.');

      case 'ClusterUnavailableError':
         return sendFailureResponse(response, 503, 'O cluster Kubernetes está indisponível.');

      default:
         break;
   }

   // um erro do cluster ao aplicar a alteração a sério (ex: sem permissão)
   if (typeof exception.code === 'number')
      return sendFailureResponse(response, 502, 'O cluster recusou a alteração.');

   sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
}


/**
 * Verificar se os campos do pedido são válidos para uma operação.
 *
 * @param   Request  request    pedido HTTP
 * @param   String   operation  operação a validar ('CREATE_PLAN' ou 'APPLY_PLAN')
 * @return  Object: { value: true, message: [erros] } se houver erros, ou { value: false }
 */
function checkInvalidFields(request, operation) {
   let errors = [];

   switch (operation) {
      case 'CREATE_PLAN':
         if (Validator.NULL_OR_EMPTY(request.body?.instruction) || typeof request.body.instruction !== 'string' || Validator.NULL_OR_EMPTY(request.body.instruction.trim()))
            errors.push('A instrução não foi preenchida.');
         else if (!Validator.MAX_CHARACTERS_LIMIT(request.body.instruction.trim(), instructionMaxCharacters))
            errors.push(`A instrução deve ter no máximo ${instructionMaxCharacters} caracteres.`);
         break;

      case 'APPLY_PLAN':
         if (!Validator.IS_OBJECT(request.body?.action))
            errors.push('A ação não foi enviada.');
         break;

      default:
         break;
   }

   if (errors.length)
      return { 'value': true, 'message': errors };
   else
      return { 'value': false };
}
