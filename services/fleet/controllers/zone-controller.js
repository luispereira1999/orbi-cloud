/**
 * Contém as funções responsáveis por controlar as interações com a API relacionadas com as zonas de operação.
 *
 * @updatedAt  23-10-2026
 */


const ZoneService = require('../services/zone-service');
const RegionService = require('../services/region-service');
const Validator = require('../utils/validator-util');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


// limite igual ao da coluna 'name' da tabela 'zones'
const nameMaxCharacters = 100;

// um polígono precisa de pelo menos 3 pontos
const boundaryMinPoints = 3;


module.exports = {
   /**
    * Obter todas as zonas de operação, com o contorno, da criada primeiro para a mais recente.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getZones: async (request, response) => {
      try {
         const zonesFound = await ZoneService.selectAll();

         sendSuccessResponse(response, 200, 'Zonas obtidas com sucesso!', zonesFound.value);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Criar uma zona de operação.
    *
    * @param   Request   request   pedido HTTP (corpo: { name, region, boundary })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   createZone: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'CREATE_ZONE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const name = String(request.body.name).trim();
      const boundary = normalizeBoundary(request.body.boundary);

      try {
         const regionFound = await RegionService.selectOne_byName(String(request.body.region).trim());
         if (!regionFound.value)
            return sendFailureResponse(response, 400, 'A região não existe.');

         const zoneInsertedId = await ZoneService.insertOne(name, regionFound.value.id, boundary);

         const zoneInserted = await ZoneService.selectOne_byZoneId(zoneInsertedId.value);

         sendSuccessResponse(response, 201, 'Zona criada com sucesso!', [zoneInserted.value]);
      } catch (exception) {
         // a coluna 'name' é UNIQUE
         if (exception.code === 'ER_DUP_ENTRY')
            return sendFailureResponse(response, 409, 'Já existe uma zona com este nome.');

         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Alterar o nome, a região e o contorno de uma zona de operação.
    *
    * @param   Request   request   pedido HTTP (params: zoneId; corpo: { name, region, boundary })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   updateZone: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'UPDATE_ZONE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const zoneId = request.params.zoneId;
      const name = String(request.body.name).trim();
      const boundary = normalizeBoundary(request.body.boundary);

      try {
         const zoneFound = await ZoneService.selectOne_byZoneId(zoneId);
         if (!zoneFound.value)
            return sendFailureResponse(response, 404, 'A zona não existe.');

         const regionFound = await RegionService.selectOne_byName(String(request.body.region).trim());
         if (!regionFound.value)
            return sendFailureResponse(response, 400, 'A região não existe.');

         await ZoneService.updateOne_byZoneId(zoneId, name, regionFound.value.id, boundary);

         const zoneUpdated = await ZoneService.selectOne_byZoneId(zoneId);

         sendSuccessResponse(response, 200, 'Zona alterada com sucesso!', [zoneUpdated.value]);
      } catch (exception) {
         if (exception.code === 'ER_DUP_ENTRY')
            return sendFailureResponse(response, 409, 'Já existe uma zona com este nome.');

         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   }
};


/**
 * Guardar só a latitude e a longitude de cada ponto do contorno (ignora outros campos que venham no pedido).
 *
 * @param   Array  boundary  contorno recebido no pedido
 * @return  Array: [{ latitude, longitude }, ...]
 */
function normalizeBoundary(boundary) {
   return boundary.map((point) => ({ latitude: point.latitude, longitude: point.longitude }));
}


/**
 * Verificar se os campos do pedido são válidos para uma operação.
 *
 * @param   Request  request    pedido HTTP
 * @param   String   operation  operação a validar ('CREATE_ZONE' ou 'UPDATE_ZONE')
 * @return  Object: { value: true, message: [erros] } se houver erros, ou { value: false }
 */
function checkInvalidFields(request, operation) {
   let errors = [];

   switch (operation) {
      case 'CREATE_ZONE':
         checkZone(request, errors);
         break;

      case 'UPDATE_ZONE':
         if (!Validator.UUID_FORMAT(request.params?.zoneId))
            errors.push('O ID da zona não é válido.');

         checkZone(request, errors);
         break;

      default:
         break;
   }

   if (errors.length)
      return { 'value': true, 'message': errors };
   else
      return { 'value': false };
}


/**
 * Verificar o nome, a região e o contorno da zona no corpo do pedido e juntar os erros à lista.
 *
 * @param   Request  request  pedido HTTP (corpo: { name, region, boundary })
 * @param   Array    errors   lista de erros
 * @return  void
 */
function checkZone(request, errors) {
   if (Validator.NULL_OR_EMPTY(request.body?.name) || Validator.NULL_OR_EMPTY(String(request.body.name).trim()))
      errors.push('O nome não foi preenchido.');
   else if (!Validator.MAX_CHARACTERS_LIMIT(String(request.body.name).trim(), nameMaxCharacters))
      errors.push(`O nome deve ter no máximo ${nameMaxCharacters} caracteres.`);

   if (Validator.NULL_OR_EMPTY(request.body?.region) || Validator.NULL_OR_EMPTY(String(request.body.region).trim()))
      errors.push('A região não foi preenchida.');

   const boundary = request.body?.boundary;
   if (!Array.isArray(boundary) || boundary.length < boundaryMinPoints)
      errors.push(`O contorno deve ter pelo menos ${boundaryMinPoints} pontos.`);
   else if (!boundary.every((point) => point && Validator.LATITUDE(point.latitude) && Validator.LONGITUDE(point.longitude)))
      errors.push('Cada ponto do contorno deve ter uma latitude (-90 a 90) e uma longitude (-180 a 180).');
}
