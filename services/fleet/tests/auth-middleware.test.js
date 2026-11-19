/**
 * Testes unitários dos middlewares de autenticação (token, perfil e token da bicicleta).
 *
 * A Autenticação é substituída por uma falsa: os tokens são assinados aqui, com um par de chaves só para os testes.
 *
 * @updatedAt  24-10-2026
 */


const crypto = require('crypto');
const jwt = require('jsonwebtoken');

jest.mock('../services/auth-service');

const AuthService = require('../services/auth-service');
const { checkToken, checkRole, checkVehicle } = require('../middlewares/auth-middleware');
const { createResponse, getBody, validId } = require('./helpers');


const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const keyId = 'chave-de-teste';


/**
 * Criar um token assinado com a chave de teste.
 *
 * @param   Object  payload  conteúdo do token (por defeito, um gestor)
 * @param   Object  options  opções do 'jsonwebtoken' (por defeito, RS256 com o 'kid' e o emissor certos)
 * @return  String: token
 */
function createToken(payload = {}, options = {}) {
   const allOptions = {
      algorithm: 'RS256',
      keyid: keyId,
      issuer: 'orbi-auth',
      subject: validId,
      ...options
   };

   // 'keyid: null' cria um token sem o kid no header
   if (allOptions.keyid === null)
      delete allOptions.keyid;

   return jwt.sign({ role: 'manager', ...payload }, privateKey, allOptions);
}

async function runCheckToken(header) {
   const request = { headers: header === undefined ? {} : { authorization: header } };
   const response = createResponse();
   const next = jest.fn();

   await checkToken(request, response, next);
   return { request, response, next };
}


describe('checkToken', () => {
   beforeEach(() => {
      AuthService.getPublicKey.mockResolvedValue({ value: publicKey });
   });

   test('sem o header Authorization responde 401', async () => {
      const { response, next } = await runCheckToken(undefined);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token não foi enviado.');
      expect(next).not.toHaveBeenCalled();
   });

   test('um header sem o prefixo Bearer responde 401', async () => {
      const { response } = await runCheckToken(createToken());

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token não foi enviado.');
   });

   test('um texto que não é um token responde 401 sem pedir chaves à Autenticação', async () => {
      const { response, next } = await runCheckToken('Bearer abc');

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token é inválido.');
      expect(AuthService.getPublicKey).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
   });

   test('um token sem o kid responde 401', async () => {
      const { response } = await runCheckToken(`Bearer ${createToken({}, { keyid: null })}`);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token é inválido.');
   });

   test('um kid desconhecido responde 401', async () => {
      AuthService.getPublicKey.mockResolvedValue({ value: null });

      const { response } = await runCheckToken(`Bearer ${createToken()}`);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token é inválido.');
   });

   test('um token assinado com outra chave responde 401', async () => {
      const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
      const forged = jwt.sign({ role: 'admin' }, other.privateKey, { algorithm: 'RS256', keyid: keyId, issuer: 'orbi-auth', subject: validId });

      const { response, next } = await runCheckToken(`Bearer ${forged}`);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token é inválido.');
      expect(next).not.toHaveBeenCalled();
   });

   test('um token com o emissor errado responde 401', async () => {
      const { response } = await runCheckToken(`Bearer ${createToken({}, { issuer: 'outro-emissor' })}`);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token é inválido.');
   });

   test('um token assinado com HS256 (algoritmo trocado) responde 401', async () => {
      const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
      const forged = jwt.sign({ role: 'admin' }, publicPem, { algorithm: 'HS256', keyid: keyId, issuer: 'orbi-auth', subject: validId });

      const { response } = await runCheckToken(`Bearer ${forged}`);

      expect(response.status).toHaveBeenCalledWith(401);
   });

   test('um token expirado responde 401 com a mensagem própria', async () => {
      const expired = createToken({ exp: Math.floor(Date.now() / 1000) - 60 });

      const { response, next } = await runCheckToken(`Bearer ${expired}`);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token expirou.');
      expect(next).not.toHaveBeenCalled();
   });

   test('um token válido guarda o utilizador em request.user e deixa passar', async () => {
      const { request, response, next } = await runCheckToken(`Bearer ${createToken({ role: 'manager' }, { expiresIn: '1h' })}`);

      expect(next).toHaveBeenCalledTimes(1);
      expect(response.status).not.toHaveBeenCalled();
      expect(request.user).toEqual({ id: validId, role: 'manager' });
      expect(AuthService.getPublicKey).toHaveBeenCalledWith(keyId);
   });

   test('com a Autenticação em baixo responde 503', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      AuthService.getPublicKey.mockRejectedValue(new Error('ECONNREFUSED'));

      const { response, next } = await runCheckToken(`Bearer ${createToken()}`);

      expect(response.status).toHaveBeenCalledWith(503);
      expect(getBody(response).message).toBe('O serviço de Autenticação está indisponível.');
      expect(next).not.toHaveBeenCalled();
   });

   test('com a Autenticação sem responder a tempo responde 504', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const timeout = new Error('timeout');
      timeout.name = 'TimeoutError';
      AuthService.getPublicKey.mockRejectedValue(timeout);

      const { response } = await runCheckToken(`Bearer ${createToken()}`);

      expect(response.status).toHaveBeenCalledWith(504);
   });
});


describe('checkRole', () => {
   test('deixa passar um perfil permitido', () => {
      const next = jest.fn();

      checkRole('manager', 'admin')({ user: { role: 'admin' } }, createResponse(), next);

      expect(next).toHaveBeenCalledTimes(1);
   });

   test.each(['customer', 'vehicle', 'qualquer'])('o perfil %s não passa e recebe 403', (role) => {
      const response = createResponse();
      const next = jest.fn();

      checkRole('manager', 'admin')({ user: { role } }, response, next);

      expect(response.status).toHaveBeenCalledWith(403);
      expect(getBody(response).message).toBe('Não tem permissão para esta operação.');
      expect(next).not.toHaveBeenCalled();
   });
});


describe('checkVehicle', () => {
   test('deixa passar o token da própria bicicleta', () => {
      const next = jest.fn();

      checkVehicle({ user: { role: 'vehicle', id: validId }, params: { vehicleId: validId } }, createResponse(), next);

      expect(next).toHaveBeenCalledTimes(1);
   });

   test('recusa o token de outra bicicleta', () => {
      const response = createResponse();
      const next = jest.fn();

      checkVehicle({ user: { role: 'vehicle', id: 'outra-bicicleta' }, params: { vehicleId: validId } }, response, next);

      expect(response.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
   });

   test.each(['manager', 'admin', 'customer'])('recusa o perfil %s, mesmo com o mesmo ID', (role) => {
      const response = createResponse();
      const next = jest.fn();

      checkVehicle({ user: { role, id: validId }, params: { vehicleId: validId } }, response, next);

      expect(response.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
   });
});
