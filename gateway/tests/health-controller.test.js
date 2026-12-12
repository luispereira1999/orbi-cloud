/**
 * Testes unitários das verificações de saúde do gateway ('/health/live' e '/health/ready').
 *
 * O gateway não tem base de dados, por isso as duas respondem sempre 200.
 *
 * @updatedAt  11-12-2026
 */


const healthController = require('../controllers/health-controller');
const { createResponse, getBody } = require('./helpers');


describe('verificações de saúde', () => {
   test('GET /health/live responde 200', () => {
      const response = createResponse();

      healthController.live({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'O serviço está a correr.', data: [] });
   });

   test('GET /health/ready responde 200, sem verificar os microsserviços', () => {
      const response = createResponse();

      healthController.ready({}, response);

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'O serviço está pronto para receber pedidos.', data: [] });
   });
});
