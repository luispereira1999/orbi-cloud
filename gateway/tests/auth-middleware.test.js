/**
 * Testes unitários do middleware que valida o token ('middlewares/auth-middleware.js').
 * Os pedidos à Autenticação são substituídos por uma versão falsa ('jest.mock').
 *
 * @updatedAt  15-10-2026
 */


const crypto = require('crypto');
const jwt = require('jsonwebtoken');

jest.mock('../services/auth-service');
const AuthService = require('../services/auth-service');
const { checkToken } = require('../middlewares/auth-middleware');
const { createResponse, getBody, createKeyPair, createToken } = require('./helpers');


const keys = createKeyPair('key-1');
const user = { id: crypto.randomUUID(), name: 'Ana Silva', email: 'ana@orbi.test', role: 'customer', isDeleted: false };

/**
 * Criar um pedido falso a uma rota protegida.
 *
 * @param   String  authorization  header 'Authorization' (sem header se não for indicado)
 * @param   Object  options        { method, path } (por omissão: 'GET /api/users/me')
 * @return  Object: pedido com 'method', 'path' e 'headers'
 */
function createRequest(authorization, options = {}) {
   return {
      method: options.method ?? 'GET',
      path: options.path ?? '/api/users/me',
      headers: authorization ? { authorization } : {}
   };
}

/**
 * Chamar o middleware com um pedido e devolver a resposta e o 'next'.
 *
 * @param   Object  request  pedido criado com 'createRequest'
 * @return  Object: { response, next }
 */
async function runCheckToken(request) {
   const response = createResponse();
   const next = jest.fn();

   await checkToken(request, response, next);

   return { response, next };
}

beforeEach(() => {
   jest.clearAllMocks();

   // por omissão, a Autenticação conhece a chave 'key-1' e a conta existe com o perfil 'customer'
   AuthService.getPublicKey.mockImplementation(async (keyId) => ({ value: keyId === 'key-1' ? keys.publicKey : null }));
   AuthService.getCurrentUser.mockResolvedValue({ value: user });
});


describe('pedidos que não exigem token', () => {
   test.each([
      ['POST', '/api/auth/signup'],
      ['POST', '/api/auth/login']
   ])('deixa passar %s %s sem token', async (method, path) => {
      const { response, next } = await runCheckToken(createRequest(null, { method, path }));

      expect(next).toHaveBeenCalled();
      expect(response.status).not.toHaveBeenCalled();
   });

   test('deixa passar uma rota inexistente sem token, para dar 404 mais à frente', async () => {
      const { next } = await runCheckToken(createRequest(null, { path: '/api/authors' }));

      expect(next).toHaveBeenCalled();
   });

   test('exige token no login com outro método (GET)', async () => {
      const { response, next } = await runCheckToken(createRequest(null, { path: '/api/auth/login' }));

      expect(response.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
   });
});


describe('validação do token', () => {
   test.each([
      ['sem o header Authorization', null],
      ['com outro tipo de autenticação', 'Basic YWRtaW46YWRtaW4=']
   ])('recusa um pedido %s (401)', async (description, authorization) => {
      const { response, next } = await runCheckToken(createRequest(authorization));

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'O token não foi enviado.' });
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token mal formado, sem pedir as chaves à Autenticação (401)', async () => {
      const { response, next } = await runCheckToken(createRequest('Bearer abc.def.ghi'));

      expect(getBody(response).message).toBe('O token é inválido.');
      expect(AuthService.getPublicKey).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token com um kid que a Autenticação não publica (401)', async () => {
      const token = createToken(keys.privateKey, { keyId: 'outra-chave' });

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response).message).toBe('O token é inválido.');
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token assinado com outra chave, mesmo com o kid certo (401)', async () => {
      const otherKeys = createKeyPair('key-1');
      const token = createToken(otherKeys.privateKey);

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response).message).toBe('O token é inválido.');
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token assinado com HS256 usando a chave pública como segredo (401)', async () => {
      const secret = keys.publicKey.export({ type: 'spki', format: 'pem' });
      const token = jwt.sign({ role: 'admin' }, secret, { algorithm: 'HS256', keyid: 'key-1', subject: user.id, issuer: 'orbi-auth' });

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response).message).toBe('O token é inválido.');
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token de outro emissor (401)', async () => {
      const token = createToken(keys.privateKey, { issuer: 'outro-sistema' });

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response).message).toBe('O token é inválido.');
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token expirado, com uma mensagem própria (401)', async () => {
      const token = createToken(keys.privateKey, { expiresIn: -10 });

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'O token expirou.' });
      expect(AuthService.getCurrentUser).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
   });
});


describe('verificação da conta na Autenticação', () => {
   test('deixa passar um token válido de uma conta que existe, e envia o mesmo header ao /me', async () => {
      const authorization = `Bearer ${createToken(keys.privateKey, { userId: user.id })}`;

      const { response, next } = await runCheckToken(createRequest(authorization));

      expect(AuthService.getCurrentUser).toHaveBeenCalledWith(authorization);
      expect(next).toHaveBeenCalled();
      expect(response.status).not.toHaveBeenCalled();
   });

   test('recusa uma conta removida ou inexistente (401)', async () => {
      AuthService.getCurrentUser.mockResolvedValue({ value: null });
      const token = createToken(keys.privateKey, { userId: user.id });

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'A sessão já não é válida.' });
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token com um perfil diferente do atual (401)', async () => {
      AuthService.getCurrentUser.mockResolvedValue({ value: { ...user, role: 'manager' } });
      const token = createToken(keys.privateKey, { userId: user.id, role: 'customer' });

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response).message).toBe('A sessão já não é válida.');
      expect(next).not.toHaveBeenCalled();
   });
});


describe('Autenticação em baixo', () => {
   const consoleError = jest.spyOn(console, 'error');

   beforeEach(() => consoleError.mockImplementation(() => {}));
   afterAll(() => consoleError.mockRestore());

   test('responde 503 se não conseguir obter as chaves públicas', async () => {
      AuthService.getPublicKey.mockRejectedValue(new TypeError('fetch failed'));
      const token = createToken(keys.privateKey);

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response)).toEqual({ status: 503, success: false, message: 'O serviço de Autenticação está indisponível.' });
      expect(next).not.toHaveBeenCalled();
   });

   test('responde 503 se o /me falhar', async () => {
      AuthService.getCurrentUser.mockRejectedValue(new Error('O \'/api/users/me\' respondeu 500.'));
      const token = createToken(keys.privateKey);

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(response.status).toHaveBeenCalledWith(503);
      expect(next).not.toHaveBeenCalled();
   });

   test('responde 504 se a Autenticação exceder o tempo limite', async () => {
      AuthService.getCurrentUser.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));
      const token = createToken(keys.privateKey);

      const { response, next } = await runCheckToken(createRequest(`Bearer ${token}`));

      expect(getBody(response)).toEqual({ status: 504, success: false, message: 'O serviço de Autenticação demorou demasiado tempo a responder.' });
      expect(next).not.toHaveBeenCalled();
   });
});


describe('tokens de bicicletas', () => {
   const vehicleId = crypto.randomUUID();
   const vehicleToken = (id = vehicleId) => createToken(keys.privateKey, { role: 'vehicle', userId: id });
   const telemetry = (id = vehicleId) => ({ method: 'POST', path: `/api/vehicles/${id}/telemetry` });

   test('deixa passar o token da bicicleta na telemetria dessa bicicleta, sem perguntar à Autenticação', async () => {
      const { response, next } = await runCheckToken(createRequest(`Bearer ${vehicleToken()}`, telemetry()));

      expect(next).toHaveBeenCalled();
      expect(response.status).not.toHaveBeenCalled();
      expect(AuthService.getCurrentUser).not.toHaveBeenCalled();
   });

   test('recusa (403) a telemetria de outra bicicleta', async () => {
      const { response, next } = await runCheckToken(createRequest(`Bearer ${vehicleToken()}`, telemetry(crypto.randomUUID())));

      expect(getBody(response)).toEqual({ status: 403, success: false, message: 'Não tem permissão para esta operação.' });
      expect(next).not.toHaveBeenCalled();
   });

   test.each([
      ['GET', '/api/vehicles'],
      ['GET', '/api/zones'],
      ['GET', '/api/users/me'],
      ['GET', '/api/vehicles/available'],
      ['PUT', '/api/zones/ID'],
      ['GET', '/api/vehicles/ID/telemetry'],
      ['POST', '/api/vehicles/ID/telemetry/extra'],
      ['POST', '/api/vehicles/ID/interventions']
   ])('recusa (403) o token da bicicleta em %s %s', async (method, path) => {
      const id = crypto.randomUUID();
      const { response, next } = await runCheckToken(createRequest(`Bearer ${vehicleToken(id)}`, { method, path: path.replace('ID', id) }));

      expect(response.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
      expect(AuthService.getCurrentUser).not.toHaveBeenCalled();
   });

   test('um token de bicicleta adulterado (perfil mudado) continua a ser inválido', async () => {
      const token = vehicleToken();
      const [header, payload, signature] = token.split('.');
      const changed = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), role: 'admin' })).toString('base64url');

      const { response, next } = await runCheckToken(createRequest(`Bearer ${header}.${changed}.${signature}`, telemetry()));

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'O token é inválido.' });
      expect(next).not.toHaveBeenCalled();
   });

   test('o token de um cliente na telemetria passa pelo gateway (a Frota é que o recusa, porque não é uma bicicleta)', async () => {
      const token = createToken(keys.privateKey, { userId: user.id });

      const { next } = await runCheckToken(createRequest(`Bearer ${token}`, telemetry()));

      expect(AuthService.getCurrentUser).toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
   });
});
