/**
 * Testes unitários das funções do controller das intervenções de manutenção.
 *
 * Os 'services' (base de dados) são substituídos por falsos: não há MySQL nem rede.
 *
 * @updatedAt  24-10-2026
 */


jest.mock('../services/intervention-service');
jest.mock('../services/intervention-type-service');
jest.mock('../services/vehicle-service');

const InterventionService = require('../services/intervention-service');
const InterventionTypeService = require('../services/intervention-type-service');
const VehicleService = require('../services/vehicle-service');
const InterventionController = require('../controllers/intervention-controller');
const { createResponse, getBody, validId } = require('./helpers');


const managerId = '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
const interventionId = '8e4f1a2b-3c5d-4e6f-9a7b-0c1d2e3f4a5b';

const createIntervention = (data = {}) => ({
   id: interventionId, vehicleId: validId, type: 'charging', note: null, managerId, createdAt: '2026-10-24 10:00:00', closedAt: null, updatedAt: '2026-10-24 10:00:00', ...data
});

const createRequest = (body = { type: 'charging' }, params = { vehicleId: validId }) => ({ params, body, user: { id: managerId, role: 'manager' } });


beforeEach(() => {
   jest.spyOn(console, 'error').mockImplementation(() => {});
});


describe('getInterventions', () => {
   const request = { params: { vehicleId: validId } };

   test('um ID que não é um UUID responde 400', async () => {
      const response = createResponse();

      await InterventionController.getInterventions({ params: { vehicleId: 'abc' } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O ID da bicicleta não é válido.');
      expect(VehicleService.selectOne_byVehicleId).not.toHaveBeenCalled();
   });

   test('uma bicicleta que não existe responde 404 e não procura intervenções', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: null });
      const response = createResponse();

      await InterventionController.getInterventions(request, response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(getBody(response).message).toBe('A bicicleta não existe.');
      expect(InterventionService.selectAll_byVehicleId).not.toHaveBeenCalled();
   });

   test('devolve as intervenções pela ordem que o service dá (a aberta primeiro)', async () => {
      const open = createIntervention({ id: 'aberta', closedAt: null });
      const closed = createIntervention({ id: 'fechada', closedAt: '2026-10-23 12:00:00' });
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: { id: validId } });
      InterventionService.selectAll_byVehicleId.mockResolvedValue({ value: [open, closed] });
      const response = createResponse();

      await InterventionController.getInterventions(request, response);

      expect(InterventionService.selectAll_byVehicleId).toHaveBeenCalledWith(validId);
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([open, closed]);
   });

   test('uma bicicleta sem intervenções devolve uma lista vazia (e não 404)', async () => {
      VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: { id: validId } });
      InterventionService.selectAll_byVehicleId.mockResolvedValue({ value: [] });
      const response = createResponse();

      await InterventionController.getInterventions(request, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([]);
   });

   test('um erro da base de dados responde 500', async () => {
      VehicleService.selectOne_byVehicleId.mockRejectedValue(new Error('segredo interno'));
      const response = createResponse();

      await InterventionController.getInterventions(request, response);

      expect(response.status).toHaveBeenCalledWith(500);
      expect(getBody(response).message).toBe('Ocorreu um erro no servidor.');
   });
});


describe('closeIntervention', () => {
   const request = { params: { vehicleId: validId, interventionId } };

   test('IDs que não são UUID respondem 400 e juntam os dois erros', async () => {
      const response = createResponse();

      await InterventionController.closeIntervention({ params: { vehicleId: 'abc', interventionId: 'xyz' } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O ID da bicicleta não é válido. | O ID da intervenção não é válido.');
      expect(InterventionService.selectOne_byInterventionId).not.toHaveBeenCalled();
   });

   test('uma intervenção que não existe responde 404', async () => {
      InterventionService.selectOne_byInterventionId.mockResolvedValue({ value: null });
      const response = createResponse();

      await InterventionController.closeIntervention(request, response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(getBody(response).message).toBe('A intervenção não existe.');
      expect(InterventionService.updateOne_close_byInterventionId).not.toHaveBeenCalled();
   });

   test('uma intervenção de outra bicicleta responde 404 (não se fecha pelo endereço errado)', async () => {
      InterventionService.selectOne_byInterventionId.mockResolvedValue({ value: createIntervention({ vehicleId: '11111111-2222-4333-8444-555555555555' }) });
      const response = createResponse();

      await InterventionController.closeIntervention(request, response);

      expect(response.status).toHaveBeenCalledWith(404);
      expect(InterventionService.updateOne_close_byInterventionId).not.toHaveBeenCalled();
   });

   test('uma intervenção já fechada responde 409', async () => {
      InterventionService.selectOne_byInterventionId.mockResolvedValue({ value: createIntervention({ closedAt: '2026-10-23 12:00:00' }) });
      const response = createResponse();

      await InterventionController.closeIntervention(request, response);

      expect(response.status).toHaveBeenCalledWith(409);
      expect(getBody(response).message).toBe('Esta intervenção já está fechada.');
      expect(InterventionService.updateOne_close_byInterventionId).not.toHaveBeenCalled();
   });

   test('se outro pedido a fechou entretanto (0 linhas), responde 409', async () => {
      InterventionService.selectOne_byInterventionId.mockResolvedValue({ value: createIntervention() });
      InterventionService.updateOne_close_byInterventionId.mockResolvedValue({ value: 0 });
      const response = createResponse();

      await InterventionController.closeIntervention(request, response);

      expect(response.status).toHaveBeenCalledWith(409);
   });

   test('fecha a intervenção e devolve-a com a data de fecho', async () => {
      const closed = createIntervention({ closedAt: '2026-10-24 11:30:00' });
      InterventionService.selectOne_byInterventionId
         .mockResolvedValueOnce({ value: createIntervention() })
         .mockResolvedValueOnce({ value: closed });
      InterventionService.updateOne_close_byInterventionId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await InterventionController.closeIntervention(request, response);

      expect(InterventionService.updateOne_close_byInterventionId).toHaveBeenCalledWith(validId, interventionId);
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).message).toBe('Intervenção fechada com sucesso!');
      expect(getBody(response).data).toEqual([closed]);
   });

   test('um erro da base de dados responde 500', async () => {
      InterventionService.selectOne_byInterventionId.mockRejectedValue(new Error('segredo interno'));
      const response = createResponse();

      await InterventionController.closeIntervention(request, response);

      expect(response.status).toHaveBeenCalledWith(500);
   });
});


describe('openIntervention', () => {
   describe('validação (400)', () => {
      test('sem body, responde 400 «tipo não foi preenchido»', async () => {
         const response = createResponse();

         // sem body, o Express deixa 'request.body' indefinido (o valor por defeito do createRequest não serve aqui)
         await InterventionController.openIntervention({ params: { vehicleId: validId }, user: { id: managerId, role: 'manager' } }, response);

         expect(response.status).toHaveBeenCalledWith(400);
         expect(getBody(response).message).toBe('O tipo não foi preenchido.');
         expect(InterventionService.insertOne).not.toHaveBeenCalled();
      });

      test('um ID inválido e um tipo inválido juntam os dois erros', async () => {
         const response = createResponse();

         await InterventionController.openIntervention(createRequest({ type: 'lavar' }, { vehicleId: 'abc' }), response);

         expect(response.status).toHaveBeenCalledWith(400);
         expect(getBody(response).message).toBe('O ID da bicicleta não é válido. | O tipo tem de ser um destes: charging, repair, repositioning.');
      });

      test('uma nota que não é texto responde 400', async () => {
         const response = createResponse();

         await InterventionController.openIntervention(createRequest({ type: 'repair', note: 123 }), response);

         expect(response.status).toHaveBeenCalledWith(400);
         expect(getBody(response).message).toBe('A nota deve ser um texto.');
      });

      test('uma nota com mais de 255 caracteres responde 400', async () => {
         const response = createResponse();

         await InterventionController.openIntervention(createRequest({ type: 'repair', note: 'a'.repeat(256) }), response);

         expect(response.status).toHaveBeenCalledWith(400);
         expect(getBody(response).message).toBe('A nota deve ter no máximo 255 caracteres.');
      });

      test('uma nota com exatamente 255 caracteres é válida', async () => {
         InterventionTypeService.selectOne_byName.mockResolvedValue({ value: 2 });
         InterventionService.insertOne.mockResolvedValue({ value: interventionId });
         InterventionService.selectOne_byInterventionId.mockResolvedValue({ value: createIntervention() });
         const response = createResponse();

         await InterventionController.openIntervention(createRequest({ type: 'repair', note: 'a'.repeat(255) }), response);

         expect(response.status).toHaveBeenCalledWith(201);
      });
   });

   describe('abrir com sucesso (201)', () => {
      beforeEach(() => {
         InterventionTypeService.selectOne_byName.mockResolvedValue({ value: 1 });
         InterventionService.insertOne.mockResolvedValue({ value: interventionId });
         InterventionService.selectOne_byInterventionId.mockResolvedValue({ value: createIntervention({ note: 'Bateria a 12%' }) });
      });

      test('guarda o tipo, a nota e o ID do gestor do token, e devolve a intervenção', async () => {
         const response = createResponse();

         await InterventionController.openIntervention(createRequest({ type: 'charging', note: 'Bateria a 12%' }), response);

         expect(InterventionTypeService.selectOne_byName).toHaveBeenCalledWith('charging');
         expect(InterventionService.insertOne).toHaveBeenCalledWith(validId, 1, 'Bateria a 12%', managerId);
         expect(InterventionService.selectOne_byInterventionId).toHaveBeenCalledWith(interventionId);
         expect(response.status).toHaveBeenCalledWith(201);
         expect(getBody(response).message).toBe('Intervenção aberta com sucesso!');
         expect(getBody(response).data).toEqual([createIntervention({ note: 'Bateria a 12%' })]);
      });

      test('sem nota, guarda null', async () => {
         await InterventionController.openIntervention(createRequest({ type: 'charging' }), createResponse());

         expect(InterventionService.insertOne).toHaveBeenCalledWith(validId, 1, null, managerId);
      });

      test('uma nota vazia ou só com espaços conta como sem nota', async () => {
         await InterventionController.openIntervention(createRequest({ type: 'charging', note: '   ' }), createResponse());

         expect(InterventionService.insertOne).toHaveBeenCalledWith(validId, 1, null, managerId);
      });

      test('a nota é guardada sem os espaços das pontas', async () => {
         await InterventionController.openIntervention(createRequest({ type: 'charging', note: '  levar  ' }), createResponse());

         expect(InterventionService.insertOne).toHaveBeenCalledWith(validId, 1, 'levar', managerId);
      });
   });

   describe('bicicleta que não pode ter uma intervenção', () => {
      beforeEach(() => {
         InterventionTypeService.selectOne_byName.mockResolvedValue({ value: 1 });
         InterventionService.insertOne.mockResolvedValue({ value: null });
      });

      test('uma bicicleta que não existe responde 404', async () => {
         VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: null });
         const response = createResponse();

         await InterventionController.openIntervention(createRequest(), response);

         expect(response.status).toHaveBeenCalledWith(404);
         expect(getBody(response).message).toBe('A bicicleta não existe.');
      });

      test('uma bicicleta que já tem uma intervenção aberta responde 409', async () => {
         VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: { status: 'out_of_service' } });
         const response = createResponse();

         await InterventionController.openIntervention(createRequest(), response);

         expect(response.status).toHaveBeenCalledWith(409);
         expect(getBody(response).message).toBe('Esta bicicleta já tem uma intervenção aberta.');
      });

      test('uma bicicleta que ficou disponível entretanto responde 409 «tenta outra vez»', async () => {
         VehicleService.selectOne_byVehicleId.mockResolvedValue({ value: { status: 'available' } });
         const response = createResponse();

         await InterventionController.openIntervention(createRequest(), response);

         expect(response.status).toHaveBeenCalledWith(409);
         expect(getBody(response).message).toBe('Esta bicicleta deixou de estar disponível. Tenta outra vez.');
      });
   });

   test('um erro da base de dados responde 500 sem mostrar detalhes', async () => {
      InterventionTypeService.selectOne_byName.mockResolvedValue({ value: 1 });
      InterventionService.insertOne.mockRejectedValue(new Error('segredo interno'));
      const response = createResponse();

      await InterventionController.openIntervention(createRequest(), response);

      expect(response.status).toHaveBeenCalledWith(500);
      expect(getBody(response).message).toBe('Ocorreu um erro no servidor.');
   });
});
