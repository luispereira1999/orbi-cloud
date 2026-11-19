/**
 * Contém as funções responsáveis por controlar as interações com a API relacionadas com as intervenções de manutenção.
 *
 * @updatedAt  24-10-2026
 */


const InterventionService = require('../services/intervention-service');
const InterventionTypeService = require('../services/intervention-type-service');
const VehicleService = require('../services/vehicle-service');
const Validator = require('../utils/validator-util');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


// tipos de intervenção (iguais aos de 'intervention_types', em 02-insert-data.sql)
const typeNames = ['charging', 'repair', 'repositioning'];

// limite igual ao da coluna 'note' da tabela 'interventions'
const noteMaxCharacters = 255;


module.exports = {
   /**
    * Obter o histórico de intervenções de uma bicicleta: a aberta primeiro e depois as fechadas, da mais recente para a mais antiga.
    *
    * @param   Request   request   pedido HTTP (params: vehicleId)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getInterventions: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'GET_INTERVENTIONS');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const vehicleId = request.params.vehicleId;

      try {
         // uma bicicleta que não existe é 404, e não uma lista vazia (uma que existe pode ainda não ter intervenções)
         const vehicleFound = await VehicleService.selectOne_byVehicleId(vehicleId);
         if (!vehicleFound.value)
            return sendFailureResponse(response, 404, 'A bicicleta não existe.');

         const interventionsFound = await InterventionService.selectAll_byVehicleId(vehicleId);

         sendSuccessResponse(response, 200, 'Intervenções obtidas com sucesso!', interventionsFound.value);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Fechar uma intervenção de manutenção: a bicicleta volta a ficar disponível (qualquer gestor pode fechar).
    *
    * @param   Request   request   pedido HTTP (params: vehicleId, interventionId)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   closeIntervention: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'CLOSE_INTERVENTION');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const { vehicleId, interventionId } = request.params;

      try {
         // a intervenção tem de existir e ser da bicicleta do endereço
         const interventionFound = await InterventionService.selectOne_byInterventionId(interventionId);
         if (!interventionFound.value || interventionFound.value.vehicleId !== vehicleId)
            return sendFailureResponse(response, 404, 'A intervenção não existe.');

         if (interventionFound.value.closedAt)
            return sendFailureResponse(response, 409, 'Esta intervenção já está fechada.');

         // 0 linhas: outro pedido fechou-a entretanto
         const interventionClosed = await InterventionService.updateOne_close_byInterventionId(vehicleId, interventionId);
         if (!interventionClosed.value)
            return sendFailureResponse(response, 409, 'Esta intervenção já está fechada.');

         // ir buscar a intervenção fechada (com a data de fecho preenchida pela base de dados)
         const interventionUpdated = await InterventionService.selectOne_byInterventionId(interventionId);

         sendSuccessResponse(response, 200, 'Intervenção fechada com sucesso!', [interventionUpdated.value]);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Abrir uma intervenção de manutenção numa bicicleta: a bicicleta fica fora de serviço até a intervenção ser fechada.
    * Só se abre numa bicicleta disponível (recusa se já tiver uma intervenção aberta).
    *
    * @param   Request   request   pedido HTTP (params: vehicleId; corpo: { type, note? }; usa 'request.user' do gestor)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   openIntervention: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'OPEN_INTERVENTION');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const vehicleId = request.params.vehicleId;

      // a nota é opcional: vazia ou só com espaços conta como sem nota
      const note = Validator.NULL_OR_EMPTY(request.body.note) || String(request.body.note).trim() === '' ? null : String(request.body.note).trim();

      try {
         const typeFound = await InterventionTypeService.selectOne_byName(request.body.type);

         const interventionInsertedId = await InterventionService.insertOne(vehicleId, typeFound.value, note, request.user.id);

         // sem ID: a bicicleta não estava disponível (ou não existe); vê-se porquê para dar a resposta certa
         if (!interventionInsertedId.value) {
            const vehicleFound = await VehicleService.selectOne_byVehicleId(vehicleId);

            if (!vehicleFound.value)
               return sendFailureResponse(response, 404, 'A bicicleta não existe.');
            if (vehicleFound.value.status === 'out_of_service')
               return sendFailureResponse(response, 409, 'Esta bicicleta já tem uma intervenção aberta.');

            // estava disponível: mudou de estado entre os dois pedidos
            return sendFailureResponse(response, 409, 'Esta bicicleta deixou de estar disponível. Tenta outra vez.');
         }

         const interventionInserted = await InterventionService.selectOne_byInterventionId(interventionInsertedId.value);

         sendSuccessResponse(response, 201, 'Intervenção aberta com sucesso!', [interventionInserted.value]);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   }
};


/**
 * Verificar se os campos do pedido são válidos para uma operação.
 *
 * @param   Request  request    pedido HTTP
 * @param   String   operation  operação a validar ('GET_INTERVENTIONS', 'OPEN_INTERVENTION' ou 'CLOSE_INTERVENTION')
 * @return  Object: { value: true, message: [erros] } se houver erros, ou { value: false }
 */
function checkInvalidFields(request, operation) {
   let errors = [];

   switch (operation) {
      case 'GET_INTERVENTIONS':
         if (!Validator.UUID_FORMAT(request.params?.vehicleId))
            errors.push('O ID da bicicleta não é válido.');
         break;

      case 'CLOSE_INTERVENTION':
         if (!Validator.UUID_FORMAT(request.params?.vehicleId))
            errors.push('O ID da bicicleta não é válido.');

         if (!Validator.UUID_FORMAT(request.params?.interventionId))
            errors.push('O ID da intervenção não é válido.');
         break;

      case 'OPEN_INTERVENTION':
         if (!Validator.UUID_FORMAT(request.params?.vehicleId))
            errors.push('O ID da bicicleta não é válido.');

         if (Validator.NULL_OR_EMPTY(request.body?.type))
            errors.push('O tipo não foi preenchido.');
         else if (!typeNames.includes(request.body.type))
            errors.push(`O tipo tem de ser um destes: ${typeNames.join(', ')}.`);

         if (!Validator.NULL_OR_EMPTY(request.body?.note)) {
            if (typeof request.body.note !== 'string')
               errors.push('A nota deve ser um texto.');
            else if (!Validator.MAX_CHARACTERS_LIMIT(request.body.note.trim(), noteMaxCharacters))
               errors.push(`A nota deve ter no máximo ${noteMaxCharacters} caracteres.`);
         }
         break;

      default:
         break;
   }

   if (errors.length)
      return { 'value': true, 'message': errors };
   else
      return { 'value': false };
}
