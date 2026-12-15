/**
 * Testes unitários das verificações de saúde ('/health/live' e '/health/ready').
 *
 * A base de dados é substituída por uma simulação: a 'ready' só responde 200 quando ela responde.
 *
 * @updatedAt  11-12-2026
 */


jest.mock('../services/default-service');

const DefaultService = require('../services/default-service');
const healthController = require('../controllers/health-controller');
const { createResponse, getBody } = require('./helpers');


describe('verificações de saúde', () => {
   beforeEach(() => {
      jest.resetAllMocks();
      jest.spyOn(console, 'error').mockImplementation(() => {});
   });

   afterEach(() => console.error.mockRestore());

   test('GET /health/live responde 200, sem verificar a base de dados', () => {
      const response = createResponse();

      healthController.live({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'O serviço está a correr.', data: [] });
      expect(DefaultService.checkConnection).not.toHaveBeenCalled();
   });

   test('GET /health/ready responde 200 quando a base de dados responde', async () => {
      DefaultService.checkConnection.mockResolvedValue({ value: true });
      const response = createResponse();

      await healthController.ready({}, response);

      expect(DefaultService.checkConnection).toHaveBeenCalledTimes(1);
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'O serviço está pronto para receber pedidos.', data: [] });
   });

   test('GET /health/ready responde 503 quando a base de dados não responde', async () => {
      DefaultService.checkConnection.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));
      const response = createResponse();

      await healthController.ready({}, response);

      expect(response.status).toHaveBeenCalledWith(503);
      expect(getBody(response)).toEqual({ status: 503, success: false, message: 'O serviço não está pronto: não consegue ligar-se à base de dados.' });
   });
});
