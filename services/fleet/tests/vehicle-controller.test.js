/**
 * Testes unitários das funções do controller das bicicletas.
 *
 * Os 'services' (base de dados) são substituídos por falsos: não há MySQL nem rede.
 *
 * @updatedAt  24-10-2026
 */


jest.mock('../services/vehicle-service');
jest.mock('../services/zone-service');

const VehicleService = require('../services/vehicle-service');
const ZoneService = require('../services/zone-service');
const VehicleController = require('../controllers/vehicle-controller');
const { createResponse, getBody, validId, funchalBoundary } = require('./helpers');


// uma bicicleta no formato da API (o que o 'Vehicle' devolve)
const createVehicle = (data = {}) => ({
   id: validId, code: 'ORB-0001', status: 'available', battery: 80, latitude: 32.648, longitude: -16.908,
   createdAt: '2026-10-24 10:00:00', updatedAt: '2026-10-24 10:00:00', ...data
});

const funchal = { id: 'z1', name: 'Funchal', region: 'Madeira', boundary: funchalBoundary };


beforeEach(() => {
   jest.spyOn(console, 'error').mockImplementation(() => {});
});


describe('getVehicles', () => {
   test('devolve as bicicletas com os motivos da sinalização', async () => {
      VehicleService.selectAll.mockResolvedValue({ value: [
         createVehicle({ code: 'ORB-0001' }),
         createVehicle({ code: 'ORB-0002', battery: 10 }),
         createVehicle({ code: 'ORB-0003', latitude: 40, longitude: 0 }),
         createVehicle({ code: 'ORB-0004', battery: 5, latitude: 40, longitude: 0 })
      ] });
      ZoneService.selectAll.mockResolvedValue({ value: [funchal] });
      const response = createResponse();

      await VehicleController.getVehicles({}, response);

      const data = getBody(response).data;
      expect(response.status).toHaveBeenCalledWith(200);
      expect(data.map((vehicle) => vehicle.flagReasons)).toEqual([[], ['low_battery'], ['outside_zone'], ['low_battery', 'outside_zone']]);
   });

   test('uma bicicleta sem telemetria ainda (bateria e localização vazias) não é sinalizada', async () => {
      VehicleService.selectAll.mockResolvedValue({ value: [createVehicle({ battery: null, latitude: null, longitude: null })] });
      ZoneService.selectAll.mockResolvedValue({ value: [funchal] });
      const response = createResponse();

      await VehicleController.getVehicles({}, response);

      expect(getBody(response).data[0].flagReasons).toEqual([]);
   });

   test('20% de bateria ainda não é bateria baixa', async () => {
      VehicleService.selectAll.mockResolvedValue({ value: [createVehicle({ battery: 20 }), createVehicle({ battery: 19 })] });
      ZoneService.selectAll.mockResolvedValue({ value: [funchal] });
      const response = createResponse();

      await VehicleController.getVehicles({}, response);

      expect(getBody(response).data.map((vehicle) => vehicle.flagReasons)).toEqual([[], ['low_battery']]);
   });

   test('um erro inesperado responde 500 sem mostrar detalhes', async () => {
      VehicleService.selectAll.mockRejectedValue(new Error('segredo interno'));
      const response = createResponse();

      await VehicleController.getVehicles({}, response);

      expect(response.status).toHaveBeenCalledWith(500);
      expect(getBody(response).message).toBe('Ocorreu um erro no servidor.');
   });
});


describe('createVehicle', () => {
   test.each([
      ['sem body', undefined],
      ['body vazio', {}],
      ['código vazio', { code: '' }],
      ['código só com espaços', { code: '   ' }]
   ])('%s responde 400 «não foi preenchido»', async (name, body) => {
      const response = createResponse();

      await VehicleController.createVehicle({ body }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O código não foi preenchido.');
      expect(VehicleService.insertOne).not.toHaveBeenCalled();
   });

   test.each(['abc', 'ORB-1', 'ORB-00001', 427])('o código %p responde 400 pelo formato', async (code) => {
      const response = createResponse();

      await VehicleController.createVehicle({ body: { code } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O código deve ter o formato ORB-0000 (ex: ORB-0427).');
      expect(VehicleService.insertOne).not.toHaveBeenCalled();
   });

   test('guarda o código sem espaços e em maiúsculas', async () => {
      VehicleService.insertOne.mockResolvedValue({ value: validId });
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle({ code: 'ORB-0005' }) });
      const response = createResponse();

      await VehicleController.createVehicle({ body: { code: ' orb-0005 ' } }, response);

      expect(VehicleService.insertOne).toHaveBeenCalledWith('ORB-0005');
   });

   test('devolve 201 com a bicicleta criada', async () => {
      VehicleService.insertOne.mockResolvedValue({ value: validId });
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle({ code: 'ORB-0005' }) });
      const response = createResponse();

      await VehicleController.createVehicle({ body: { code: 'ORB-0005' } }, response);

      expect(response.status).toHaveBeenCalledWith(201);
      expect(getBody(response).data).toEqual([createVehicle({ code: 'ORB-0005' })]);
      expect(VehicleService.selectOne_byVehicleId).toHaveBeenCalledWith(validId);
   });

   test('um código repetido responde 409', async () => {
      VehicleService.insertOne.mockRejectedValue(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
      const response = createResponse();

      await VehicleController.createVehicle({ body: { code: 'ORB-0005' } }, response);

      expect(response.status).toHaveBeenCalledWith(409);
      expect(getBody(response).message).toBe('Já existe uma bicicleta com este código.');
   });

   test('outro erro da base de dados responde 500', async () => {
      VehicleService.insertOne.mockRejectedValue(new Error('ECONNREFUSED'));
      const response = createResponse();

      await VehicleController.createVehicle({ body: { code: 'ORB-0005' } }, response);

      expect(response.status).toHaveBeenCalledWith(500);
   });
});


describe('getVehicle', () => {
   test('um ID que não é um UUID responde 400', async () => {
      const response = createResponse();

      await VehicleController.getVehicle({ params: { vehicleId: 'abc' } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O ID da bicicleta não é válido.');
      expect(VehicleService.selectOne_byVehicleId).not.toHaveBeenCalled();
   });

   test('uma bicicleta que não existe responde 404', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: null });
      const response = createResponse();

      await VehicleController.getVehicle({ params: { vehicleId: validId } }, response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(getBody(response).message).toBe('A bicicleta não existe.');
   });

   test('devolve a bicicleta', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle() });
      const response = createResponse();

      await VehicleController.getVehicle({ params: { vehicleId: validId } }, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([createVehicle()]);
   });
});


describe('updateVehicle', () => {
   test('um ID inválido e um código inválido juntam os dois erros no 400', async () => {
      const response = createResponse();

      await VehicleController.updateVehicle({ params: { vehicleId: 'abc' }, body: { code: 'xx' } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O ID da bicicleta não é válido. | O código deve ter o formato ORB-0000 (ex: ORB-0427).');
   });

   test('uma bicicleta que não existe responde 404', async () => {
      VehicleService.updateOne_code_byVehicleId.mockResolvedValue({ value: 0 });
      const response = createResponse();

      await VehicleController.updateVehicle({ params: { vehicleId: validId }, body: { code: 'ORB-0010' } }, response);

      expect(response.status).toHaveBeenCalledWith(404);
   });

   test('um código que já é de outra bicicleta responde 409', async () => {
      VehicleService.updateOne_code_byVehicleId.mockRejectedValue(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
      const response = createResponse();

      await VehicleController.updateVehicle({ params: { vehicleId: validId }, body: { code: 'ORB-0010' } }, response);

      expect(response.status).toHaveBeenCalledWith(409);
   });

   test('altera o código (sem espaços e em maiúsculas) e devolve a bicicleta', async () => {
      VehicleService.updateOne_code_byVehicleId.mockResolvedValue({ value: 1 });
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle({ code: 'ORB-0010' }) });
      const response = createResponse();

      await VehicleController.updateVehicle({ params: { vehicleId: validId }, body: { code: ' orb-0010 ' } }, response);

      expect(VehicleService.updateOne_code_byVehicleId).toHaveBeenCalledWith(validId, 'ORB-0010');
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data[0].code).toBe('ORB-0010');
   });
});


describe('deleteVehicle', () => {
   const request = { params: { vehicleId: validId } };

   test('um ID inválido responde 400', async () => {
      const response = createResponse();

      await VehicleController.deleteVehicle({ params: { vehicleId: 'abc' } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
   });

   test('uma bicicleta que não existe (ou já foi retirada) responde 404', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: null });
      const response = createResponse();

      await VehicleController.deleteVehicle(request, response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(VehicleService.deleteOne_byVehicleId).not.toHaveBeenCalled();
   });

   test('uma bicicleta com uma intervenção aberta não é retirada: 409', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle({ status: 'out_of_service' }) });
      const response = createResponse();

      await VehicleController.deleteVehicle(request, response);

      expect(response.status).toHaveBeenCalledWith(409);
      expect(getBody(response).message).toContain('intervenção');
      expect(VehicleService.deleteOne_byVehicleId).not.toHaveBeenCalled();
   });

   test('se a bicicleta deixou de estar disponível entretanto (o UPDATE não mexeu em nenhuma linha), responde 409', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle() });
      VehicleService.deleteOne_byVehicleId.mockResolvedValue({ value: 0 });
      const response = createResponse();

      await VehicleController.deleteVehicle(request, response);

      expect(response.status).toHaveBeenCalledWith(409);
      expect(getBody(response).message).toContain('deixou de estar disponível');
   });

   test('retira uma bicicleta disponível', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle() });
      VehicleService.deleteOne_byVehicleId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await VehicleController.deleteVehicle(request, response);

      expect(VehicleService.deleteOne_byVehicleId).toHaveBeenCalledWith(validId);
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([]);
   });
});


describe('receiveTelemetry', () => {
   const validBody = { battery: 74, latitude: 32.65, longitude: -16.9 };

   test('sem nenhum campo, responde 400 com os três erros', async () => {
      const response = createResponse();

      await VehicleController.receiveTelemetry({ params: { vehicleId: validId }, body: {} }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('A bateria não foi enviada. | A latitude não foi enviada. | A longitude não foi enviada.');
   });

   test.each([
      [{ ...validBody, battery: 120 }, 'A bateria deve ser um número inteiro de 0 a 100.'],
      [{ ...validBody, battery: 80.5 }, 'A bateria deve ser um número inteiro de 0 a 100.'],
      [{ ...validBody, battery: '80' }, 'A bateria deve ser um número inteiro de 0 a 100.'],
      [{ ...validBody, latitude: 91 }, 'A latitude deve ser um número de -90 a 90.'],
      [{ ...validBody, longitude: -181 }, 'A longitude deve ser um número de -180 a 180.'],
      [{ ...validBody, longitude: '-16.9' }, 'A longitude deve ser um número de -180 a 180.']
   ])('%j responde 400', async (body, message) => {
      const response = createResponse();

      await VehicleController.receiveTelemetry({ params: { vehicleId: validId }, body }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe(message);
      expect(VehicleService.updateOne_telemetry_byVehicleId).not.toHaveBeenCalled();
   });

   test('a bateria 0 e a latitude e longitude 0 são válidas (não contam como vazias)', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle() });
      VehicleService.updateOne_telemetry_byVehicleId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await VehicleController.receiveTelemetry({ params: { vehicleId: validId }, body: { battery: 0, latitude: 0, longitude: 0 } }, response);

      expect(response.status).toHaveBeenCalledWith(200);
   });

   test('uma bicicleta que não existe responde 404 e não guarda nada', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: null });
      const response = createResponse();

      await VehicleController.receiveTelemetry({ params: { vehicleId: validId }, body: validBody }, response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(VehicleService.updateOne_telemetry_byVehicleId).not.toHaveBeenCalled();
   });

   test('se a bicicleta for retirada entre os dois pedidos (0 linhas), responde 404', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle() });
      VehicleService.updateOne_telemetry_byVehicleId.mockResolvedValue({ value: 0 });
      const response = createResponse();

      await VehicleController.receiveTelemetry({ params: { vehicleId: validId }, body: validBody }, response);

      expect(response.status).toHaveBeenCalledWith(404);
   });

   test('guarda a bateria e a posição e responde 200', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: createVehicle() });
      VehicleService.updateOne_telemetry_byVehicleId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await VehicleController.receiveTelemetry({ params: { vehicleId: validId }, body: validBody }, response);

      expect(VehicleService.updateOne_telemetry_byVehicleId).toHaveBeenCalledWith(validId, 74, 32.65, -16.9);
      expect(response.status).toHaveBeenCalledWith(200);
   });
});

describe('getAvailableVehicles', () => {
   const query = { lat: '32.649', lng: '-16.908', radius: '1000' };

   test.each([
      [{ lng: '-16.9', radius: '1000' }, 'A latitude (lat)'],
      [{ lat: 'abc', lng: '-16.9', radius: '1000' }, 'A latitude (lat)'],
      [{ lat: '32.6', radius: '1000' }, 'A longitude (lng)'],
      [{ lat: '32.6', lng: '200', radius: '1000' }, 'A longitude (lng)'],
      [{ lat: '32.6', lng: '-16.9' }, 'O raio (radius)'],
      [{ lat: '32.6', lng: '-16.9', radius: '0' }, 'O raio (radius)'],
      [{ lat: '32.6', lng: '-16.9', radius: '50000' }, 'O raio (radius)']
   ])('%j responde 400', async (badQuery, messageStart) => {
      const response = createResponse();

      await VehicleController.getAvailableVehicles({ query: badQuery }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message.startsWith(messageStart)).toBe(true);
      expect(VehicleService.selectAll_available).not.toHaveBeenCalled();
   });

   test('pede à base de dados só as bicicletas com 20% de bateria ou mais', async () => {
      VehicleService.selectAll_available.mockResolvedValue({ value: [] });
      ZoneService.selectAll.mockResolvedValue({ value: [funchal] });

      await VehicleController.getAvailableVehicles({ query }, createResponse());

      expect(VehicleService.selectAll_available).toHaveBeenCalledWith(20);
   });

   test('só devolve as que estão dentro de uma zona e dentro do raio, da mais perto para a mais longe', async () => {
      VehicleService.selectAll_available.mockResolvedValue({ value: [
         createVehicle({ code: 'LONGE', latitude: 32.6485, longitude: -16.9060 }),
         createVehicle({ code: 'PERTO', latitude: 32.6490, longitude: -16.9081 }),
         createVehicle({ code: 'FORA-DA-ZONA', latitude: 32.6600, longitude: -16.9080 }),
         createVehicle({ code: 'FORA-DO-RAIO', latitude: 32.6455, longitude: -16.9140 })
      ] });
      ZoneService.selectAll.mockResolvedValue({ value: [funchal] });
      const response = createResponse();

      await VehicleController.getAvailableVehicles({ query: { ...query, radius: '500' } }, response);

      const data = getBody(response).data;
      expect(response.status).toHaveBeenCalledWith(200);
      expect(data.map((vehicle) => vehicle.code)).toEqual(['PERTO', 'LONGE']);
      expect(data[0].distance).toBeLessThan(data[1].distance);
      expect(typeof data[0].distance).toBe('number');
   });

   test('sem bicicletas devolve uma lista vazia', async () => {
      VehicleService.selectAll_available.mockResolvedValue({ value: [] });
      ZoneService.selectAll.mockResolvedValue({ value: [funchal] });
      const response = createResponse();

      await VehicleController.getAvailableVehicles({ query }, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([]);
   });
});
