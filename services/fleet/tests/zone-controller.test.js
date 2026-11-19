/**
 * Testes unitários das funções do controller das zonas de operação.
 *
 * Os 'services' (base de dados) são substituídos por falsos: não há MySQL.
 *
 * @updatedAt  19-11-2026
 */


jest.mock('../services/zone-service');
jest.mock('../services/region-service');

const ZoneService = require('../services/zone-service');
const RegionService = require('../services/region-service');
const ZoneController = require('../controllers/zone-controller');
const { createResponse, getBody, validId, funchalBoundary } = require('./helpers');


const madeira = { id: 1, name: 'Madeira', vatRate: 22 };
const azores = { id: 2, name: 'Açores', vatRate: 16 };

const createZone = (data = {}) => ({ id: validId, name: 'Funchal Centro', region: 'Madeira', boundary: funchalBoundary, ...data });

const validBody = () => ({
   name: 'Funchal Centro', region: 'Madeira', boundary: funchalBoundary
});


beforeEach(() => {
   jest.spyOn(console, 'error').mockImplementation(() => {});
});


describe('getZones', () => {
   test('devolve as zonas', async () => {
      ZoneService.selectAll.mockResolvedValue({ value: [createZone()] });
      const response = createResponse();

      await ZoneController.getZones({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([createZone()]);
   });

   test('um erro inesperado responde 500', async () => {
      ZoneService.selectAll.mockRejectedValue(new Error('ECONNREFUSED'));
      const response = createResponse();

      await ZoneController.getZones({}, response);

      expect(response.status).toHaveBeenCalledWith(500);
   });
});


describe('createZone', () => {
   test('sem body responde 400 com os erros de todos os campos', async () => {
      const response = createResponse();

      await ZoneController.createZone({ body: undefined }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe(
         'O nome não foi preenchido. | A região não foi preenchida. | O contorno deve ter pelo menos 3 pontos.'
      );
   });

   test.each([
      ['nome só com espaços', (body) => { body.name = '   '; }, 'O nome não foi preenchido.'],
      ['nome com mais de 100 caracteres', (body) => { body.name = 'a'.repeat(101); }, 'O nome deve ter no máximo 100 caracteres.'],
      ['região vazia', (body) => { body.region = ''; }, 'A região não foi preenchida.'],
      ['contorno com 2 pontos', (body) => { body.boundary = body.boundary.slice(0, 2); }, 'O contorno deve ter pelo menos 3 pontos.'],
      ['contorno que não é uma lista', (body) => { body.boundary = 'abc'; }, 'O contorno deve ter pelo menos 3 pontos.'],
      ['ponto com latitude fora dos limites', (body) => { body.boundary[0].latitude = 200; }, 'Cada ponto do contorno deve ter uma latitude (-90 a 90) e uma longitude (-180 a 180).'],
      ['ponto com a longitude em texto', (body) => { body.boundary[1].longitude = '-16.9'; }, 'Cada ponto do contorno deve ter uma latitude (-90 a 90) e uma longitude (-180 a 180).']
   ])('%s responde 400', async (name, change, message) => {
      const body = JSON.parse(JSON.stringify(validBody()));
      change(body);
      const response = createResponse();

      await ZoneController.createZone({ body }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe(message);
      expect(ZoneService.insertOne).not.toHaveBeenCalled();
   });

   test('uma região que não existe responde 400 e não guarda nada', async () => {
      RegionService.selectOne_byName.mockResolvedValue({ value: null });
      const response = createResponse();

      await ZoneController.createZone({ body: { ...validBody(), region: 'Lisboa' } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('A região não existe.');
      expect(ZoneService.insertOne).not.toHaveBeenCalled();
   });

   test('guarda a zona com o ID da região e responde 201', async () => {
      RegionService.selectOne_byName.mockResolvedValue({ value: madeira });
      ZoneService.insertOne.mockResolvedValue({ value: validId });
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: createZone() });
      const response = createResponse();

      await ZoneController.createZone({ body: validBody() }, response);

      expect(ZoneService.insertOne).toHaveBeenCalledWith('Funchal Centro', 1, funchalBoundary);
      expect(response.status).toHaveBeenCalledWith(201);
      expect(getBody(response).data).toEqual([createZone()]);
   });

   test('ignora campos a mais nos pontos do contorno', async () => {
      RegionService.selectOne_byName.mockResolvedValue({ value: madeira });
      ZoneService.insertOne.mockResolvedValue({ value: validId });
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: createZone() });
      const body = validBody();
      body.boundary = body.boundary.map((point) => ({ ...point, extra: 'x' }));

      await ZoneController.createZone({ body }, createResponse());

      expect(ZoneService.insertOne).toHaveBeenCalledWith('Funchal Centro', 1, funchalBoundary);
   });

   test('um nome repetido responde 409', async () => {
      RegionService.selectOne_byName.mockResolvedValue({ value: madeira });
      ZoneService.insertOne.mockRejectedValue(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
      const response = createResponse();

      await ZoneController.createZone({ body: validBody() }, response);

      expect(response.status).toHaveBeenCalledWith(409);
      expect(getBody(response).message).toBe('Já existe uma zona com este nome.');
   });
});


describe('updateZone', () => {
   const updateBody = () => ({ name: 'Funchal Centro e Lido', region: 'Madeira', boundary: funchalBoundary });
   const request = (body = updateBody()) => ({ params: { zoneId: validId }, body });

   test('um ID que não é um UUID responde 400', async () => {
      const response = createResponse();

      await ZoneController.updateZone({ params: { zoneId: 'abc' }, body: updateBody() }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O ID da zona não é válido.');
   });

   test('uma zona que não existe responde 404', async () => {
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: null });
      const response = createResponse();

      await ZoneController.updateZone(request(), response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(getBody(response).message).toBe('A zona não existe.');
   });

   test('uma região que não existe responde 400', async () => {
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: createZone() });
      RegionService.selectOne_byName.mockResolvedValue({ value: null });
      const response = createResponse();

      await ZoneController.updateZone(request({ ...updateBody(), region: 'Lisboa' }), response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(ZoneService.updateOne_byZoneId).not.toHaveBeenCalled();
   });

   test('altera a zona e responde 200', async () => {
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: createZone() });
      RegionService.selectOne_byName.mockResolvedValue({ value: madeira });
      ZoneService.updateOne_byZoneId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await ZoneController.updateZone(request(), response);

      expect(ZoneService.updateOne_byZoneId).toHaveBeenCalledWith(validId, 'Funchal Centro e Lido', 1, funchalBoundary);
      expect(response.status).toHaveBeenCalledWith(200);
   });

   test('muda a região da zona', async () => {
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: createZone({ region: 'Madeira' }) });
      RegionService.selectOne_byName.mockResolvedValue({ value: azores });
      ZoneService.updateOne_byZoneId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await ZoneController.updateZone(request({ ...updateBody(), region: 'Açores' }), response);

      expect(ZoneService.updateOne_byZoneId).toHaveBeenCalledTimes(1);
      expect(ZoneService.updateOne_byZoneId).toHaveBeenCalledWith(validId, 'Funchal Centro e Lido', 2, funchalBoundary);
      expect(response.status).toHaveBeenCalledWith(200);
   });

   test('um nome que já é de outra zona responde 409', async () => {
      ZoneService.selectOne_byZoneId.mockResolvedValue({ value: createZone() });
      RegionService.selectOne_byName.mockResolvedValue({ value: madeira });
      ZoneService.updateOne_byZoneId.mockRejectedValue(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
      const response = createResponse();

      await ZoneController.updateZone(request(), response);

      expect(response.status).toHaveBeenCalledWith(409);
   });
});
