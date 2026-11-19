/**
 * Testes unitários das respostas de erro do encaminhamento ('middlewares/proxy-middleware.js').
 *
 * @updatedAt  15-10-2026
 */


// o 'http-proxy-middleware' é um módulo ES, que o Jest não carrega nesta versão do Node (e estes testes não o usam)
jest.mock('http-proxy-middleware', () => ({ createProxyMiddleware: jest.fn() }));
const { handleProxyError } = require('../middlewares/proxy-middleware');
const { createResponse, getBody } = require('./helpers');


const service = { id: 'auth', name: 'Autenticação' };
const consoleError = jest.spyOn(console, 'error');

beforeEach(() => consoleError.mockImplementation(() => {}));
afterAll(() => consoleError.mockRestore());


describe('handleProxyError', () => {
   test('responde 503 quando o microsserviço está desligado', () => {
      const response = createResponse();
      const error = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });

      handleProxyError(service, error, { method: 'GET', url: '/api/users/me' }, response);

      expect(getBody(response)).toEqual({ status: 503, success: false, message: 'O serviço de Autenticação está indisponível.' });
   });

   test('responde 504 quando o microsserviço excede o tempo limite', () => {
      const response = createResponse();
      const error = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });

      handleProxyError(service, error, { method: 'GET', url: '/api/users/me', isTimedOut: true }, response);

      expect(getBody(response)).toEqual({ status: 504, success: false, message: 'O serviço de Autenticação demorou demasiado tempo a responder.' });
   });

   test('só termina a resposta se ela já tiver começado a ser enviada', () => {
      const response = createResponse();
      response.headersSent = true;

      handleProxyError(service, new Error('socket hang up'), { method: 'GET', url: '/api/users/me' }, response);

      expect(response.end).toHaveBeenCalled();
      expect(response.status).not.toHaveBeenCalled();
   });
});
