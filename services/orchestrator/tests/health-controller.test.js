/**
 * Testes unitários da rota de estado ('GET /api') e das verificações de saúde ('/health/live' e '/health/ready').
 *
 * O Orquestrador não tem base de dados, por isso as três respondem sempre 200.
 *
 * @updatedAt  21-11-2026
 */


const defaultController = require('../controllers/default-controller');
const healthController = require('../controllers/health-controller');
const { createResponse, getBody } = require('./helpers');


describe('rota de estado e verificações de saúde', () => {
   test('GET /api responde 200 com a API online', () => {
      const response = createResponse();

      defaultController.default({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'A API está online!', data: [] });
   });

   test('GET /health/live responde 200', () => {
      const response = createResponse();

      healthController.live({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).message).toBe('O serviço está a correr.');
   });

   test('GET /health/ready responde 200', () => {
      const response = createResponse();

      healthController.ready({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).message).toBe('O serviço está pronto para receber pedidos.');
   });
});
