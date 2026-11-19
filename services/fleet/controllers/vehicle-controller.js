/**
 * Contém as funções responsáveis por controlar as interações com a API relacionadas com as bicicletas.
 *
 * @updatedAt  19-11-2026
 */


const VehicleService = require('../services/vehicle-service');
const ZoneService = require('../services/zone-service');
const Validator = require('../utils/validator-util');
const GeoUtil = require('../utils/geo-util');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


// limiar fixo de bateria (20%): abaixo disto a bicicleta não aparece no mapa do cliente e é sinalizada
const { lowBatteryThreshold } = require('../utils/rules-util');

// raio máximo da pesquisa de bicicletas perto do cliente, em metros
const maxRadiusMeters = 10000;


module.exports = {
   /**
    * Obter todas as bicicletas do inventário (sem as retiradas), ordenadas pelo código,
    * cada uma com os motivos da sinalização para intervenção ('flagReasons': vazio se não estiver sinalizada).
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getVehicles: async (request, response) => {
      try {
         const vehiclesFound = await VehicleService.selectAll();
         const zonesFound = await ZoneService.selectAll();

         for (const vehicle of vehiclesFound.value)
            vehicle.flagReasons = getFlagReasons(vehicle, zonesFound.value);

         sendSuccessResponse(response, 200, 'Bicicletas obtidas com sucesso!', vehiclesFound.value);
      } catch (exception) {
         // escreve o erro verdadeiro no terminal, para quem programa
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Adicionar uma bicicleta ao inventário, só com o código.
    *
    * @param   Request   request   pedido HTTP (corpo: { code })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   createVehicle: async (request, response) => {
      // verificar o pedido antes de tocar na base de dados (se estiver mal, responde 400 e para aqui)
      const invalidFields = checkInvalidFields(request, 'CREATE_VEHICLE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      // ex: ' orb-0005 ' fica 'ORB-0005', para não haver o mesmo código escrito de duas maneiras
      const code = normalizeCode(request.body.code);

      try {
         // guardar a bicicleta no MySQL; o service devolve o id criado, ex: { value: '3f2b...' }
         const vehicleInsertedId = await VehicleService.insertOne(code);

         // ir buscar a bicicleta acabada de guardar (com o estado e as datas preenchidos pelo MySQL)
         const vehicleInserted = await VehicleService.selectOne_byVehicleId(vehicleInsertedId.value);

         // 201 = "criado"
         sendSuccessResponse(response, 201, 'Bicicleta adicionada com sucesso!', [vehicleInserted.value]);
      } catch (exception) {
         // a coluna 'code' é UNIQUE: um código repetido (mesmo de uma bicicleta retirada) é recusado pela base de dados
         if (exception.code === 'ER_DUP_ENTRY')
            return sendFailureResponse(response, 409, 'Já existe uma bicicleta com este código.');

         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Obter as bicicletas disponíveis perto de uma localização, para o mapa do cliente: disponíveis, com bateria igual ou acima do limiar
    * e dentro de uma zona de operação, ordenadas da mais perto para a mais longe (com a distância em metros).
    *
    * @param   Request   request   pedido HTTP (query: lat, lng, radius em metros)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getAvailableVehicles: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'GET_AVAILABLE_VEHICLES');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      // os valores da query chegam sempre como texto, ex: '32.65'
      const clientPoint = { latitude: Number(request.query.lat), longitude: Number(request.query.lng) };
      const radius = Number(request.query.radius);

      try {
         const vehiclesFound = await VehicleService.selectAll_available(lowBatteryThreshold);
         const zonesFound = await ZoneService.selectAll();

         const vehiclesNearby = vehiclesFound.value
            // só as que estão dentro de uma zona de operação
            .filter((vehicle) => GeoUtil.findZone(vehicle, zonesFound.value))
            // distância de cada uma ao cliente
            .map((vehicle) => ({ ...vehicle, distance: Math.round(GeoUtil.distanceInMeters(clientPoint, vehicle)) }))
            // só as que estão dentro do raio
            .filter((vehicle) => vehicle.distance <= radius)
            // da mais perto para a mais longe
            .sort((a, b) => a.distance - b.distance);

         sendSuccessResponse(response, 200, 'Bicicletas disponíveis obtidas com sucesso!', vehiclesNearby);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Obter uma bicicleta do inventário pelo ID (ex: depois de o cliente ler o código QR).
    *
    * @param   Request   request   pedido HTTP (params: vehicleId)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getVehicle: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'GET_VEHICLE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      try {
         const vehicleFound = await VehicleService.selectOne_byVehicleId(request.params.vehicleId);
         if (!vehicleFound.value)
            return sendFailureResponse(response, 404, 'A bicicleta não existe.');

         sendSuccessResponse(response, 200, 'Bicicleta obtida com sucesso!', [vehicleFound.value]);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Alterar o código de uma bicicleta do inventário.
    *
    * @param   Request   request   pedido HTTP (params: vehicleId; corpo: { code })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   updateVehicle: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'UPDATE_VEHICLE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const vehicleId = request.params.vehicleId;
      const code = normalizeCode(request.body.code);

      try {
         const vehicleUpdated = await VehicleService.updateOne_code_byVehicleId(vehicleId, code);
         if (!vehicleUpdated.value)
            return sendFailureResponse(response, 404, 'A bicicleta não existe.');

         // ir buscar a bicicleta alterada (com a data de alteração preenchida pelo MySQL)
         const vehicleFound = await VehicleService.selectOne_byVehicleId(vehicleId);

         sendSuccessResponse(response, 200, 'Bicicleta alterada com sucesso!', [vehicleFound.value]);
      } catch (exception) {
         // o código novo já é de outra bicicleta (a coluna 'code' é UNIQUE)
         if (exception.code === 'ER_DUP_ENTRY')
            return sendFailureResponse(response, 409, 'Já existe uma bicicleta com este código.');

         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Receber a telemetria de uma bicicleta (enviada pelo equipamento da bicicleta): o nível de bateria e a localização.
    *
    * @param   Request   request   pedido HTTP (params: vehicleId; corpo: { battery, latitude, longitude })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   receiveTelemetry: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'RECEIVE_TELEMETRY');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const vehicleId = request.params.vehicleId;
      const { battery, latitude, longitude } = request.body;

      try {
         const vehicleFound = await VehicleService.selectOne_byVehicleId(vehicleId);
         if (!vehicleFound.value)
            return sendFailureResponse(response, 404, 'A bicicleta não existe.');

         const vehicleUpdated = await VehicleService.updateOne_telemetry_byVehicleId(vehicleId, battery, latitude, longitude);
         if (!vehicleUpdated.value)
            return sendFailureResponse(response, 404, 'A bicicleta não existe.');

         // o equipamento não precisa de dados de volta, só de saber que correu bem
         sendSuccessResponse(response, 200, 'Telemetria recebida com sucesso!', []);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Retirar uma bicicleta do inventário (soft delete), só se não tiver uma intervenção aberta.
    *
    * @param   Request   request   pedido HTTP (params: vehicleId)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   deleteVehicle: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'DELETE_VEHICLE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const vehicleId = request.params.vehicleId;

      try {
         const vehicleFound = await VehicleService.selectOne_byVehicleId(vehicleId);
         if (!vehicleFound.value)
            return sendFailureResponse(response, 404, 'A bicicleta não existe.');

         // a bicicleta só fica fora de serviço enquanto tiver uma intervenção aberta
         if (vehicleFound.value.status === 'out_of_service')
            return sendFailureResponse(response, 409, 'Esta bicicleta tem uma intervenção aberta. Fecha a intervenção antes de a retirar.');

         // o service só retira se ainda estiver disponível (pode ter sido aberta uma intervenção entretanto)
         const vehicleDeleted = await VehicleService.deleteOne_byVehicleId(vehicleId);
         if (!vehicleDeleted.value)
            return sendFailureResponse(response, 409, 'Esta bicicleta deixou de estar disponível. Tenta outra vez.');

         sendSuccessResponse(response, 200, 'Bicicleta retirada do inventário com sucesso!', []);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   }
};


/**
 * Obter os motivos para uma bicicleta ser sinalizada para intervenção.
 * Sem telemetria ainda (bateria ou localização vazias), não se sabe, por isso esse motivo não entra.
 *
 * @param   Vehicle  vehicle  a bicicleta
 * @param   Array    zones    zonas (Zone), da criada primeiro para a mais recente
 * @return  Array: motivos ('low_battery', 'outside_zone'); vazio se não estiver sinalizada
 */
function getFlagReasons(vehicle, zones) {
   const reasons = [];

   if (vehicle.battery !== null && vehicle.battery < lowBatteryThreshold)
      reasons.push('low_battery');

   if (vehicle.latitude !== null && vehicle.longitude !== null && !GeoUtil.findZone(vehicle, zones))
      reasons.push('outside_zone');

   return reasons;
}


/**
 * Pôr o código de uma bicicleta no formato guardado: sem espaços à volta e em maiúsculas.
 *
 * @param   String  code  código recebido no pedido (ex: ' orb-0005 ')
 * @return  String: código normalizado (ex: 'ORB-0005')
 */
function normalizeCode(code) {
   return String(code).trim().toUpperCase();
}


/**
 * Verificar se os campos do pedido são válidos para uma operação.
 *
 * @param   Request  request    pedido HTTP
 * @param   String   operation  operação a validar ('CREATE_VEHICLE', 'GET_AVAILABLE_VEHICLES', 'GET_VEHICLE', 'UPDATE_VEHICLE', 'RECEIVE_TELEMETRY' ou 'DELETE_VEHICLE')
 * @return  Object: { value: true, message: [erros] } se houver erros, ou { value: false }
 */
function checkInvalidFields(request, operation) {
   let errors = [];

   switch (operation) {
      case 'CREATE_VEHICLE':
         checkCode(request, errors);
         break;

      case 'GET_VEHICLE':
      case 'DELETE_VEHICLE':
         checkVehicleId(request, errors);
         break;

      case 'UPDATE_VEHICLE':
         checkVehicleId(request, errors);
         checkCode(request, errors);
         break;

      case 'GET_AVAILABLE_VEHICLES':
         // os valores da query chegam como texto: 'abc' passa a NaN e falha a validação
         if (Validator.NULL_OR_EMPTY(request.query?.lat) || !Validator.LATITUDE(Number(request.query.lat)))
            errors.push('A latitude (lat) deve ser um número de -90 a 90.');

         if (Validator.NULL_OR_EMPTY(request.query?.lng) || !Validator.LONGITUDE(Number(request.query.lng)))
            errors.push('A longitude (lng) deve ser um número de -180 a 180.');

         if (Validator.NULL_OR_EMPTY(request.query?.radius) || !(Number(request.query.radius) > 0 && Number(request.query.radius) <= maxRadiusMeters))
            errors.push(`O raio (radius) deve ser um número de metros maior do que 0 e até ${maxRadiusMeters}.`);
         break;

      case 'RECEIVE_TELEMETRY':
         checkVehicleId(request, errors);

         if (Validator.NULL_OR_EMPTY(request.body?.battery))
            errors.push('A bateria não foi enviada.');
         else if (!Validator.BATTERY_LEVEL(request.body.battery))
            errors.push('A bateria deve ser um número inteiro de 0 a 100.');

         if (Validator.NULL_OR_EMPTY(request.body?.latitude))
            errors.push('A latitude não foi enviada.');
         else if (!Validator.LATITUDE(request.body.latitude))
            errors.push('A latitude deve ser um número de -90 a 90.');

         if (Validator.NULL_OR_EMPTY(request.body?.longitude))
            errors.push('A longitude não foi enviada.');
         else if (!Validator.LONGITUDE(request.body.longitude))
            errors.push('A longitude deve ser um número de -180 a 180.');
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
 * Verificar o ID da bicicleta no endereço (ex: /api/vehicles/3f2b...) e juntar o erro à lista.
 *
 * @param   Request  request  pedido HTTP (params: vehicleId)
 * @param   Array    errors   lista de erros
 * @return  void
 */
function checkVehicleId(request, errors) {
   if (!Validator.UUID_FORMAT(request.params?.vehicleId))
      errors.push('O ID da bicicleta não é válido.');
}


/**
 * Verificar o código da bicicleta no corpo do pedido e juntar o erro à lista.
 *
 * @param   Request  request  pedido HTTP (corpo: { code })
 * @param   Array    errors   lista de erros
 * @return  void
 */
function checkCode(request, errors) {
   if (Validator.NULL_OR_EMPTY(request.body?.code) || Validator.NULL_OR_EMPTY(String(request.body.code).trim()))
      errors.push('O código não foi preenchido.');
   else if (!Validator.VEHICLE_CODE_FORMAT(normalizeCode(request.body.code)))
      errors.push('O código deve ter o formato ORB-0000 (ex: ORB-0427).');
}