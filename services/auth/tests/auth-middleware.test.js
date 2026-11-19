/**
 * Testes unitários dos middlewares de autenticação ('middlewares/auth-middleware.js').
 * A base de dados é substituída por uma versão falsa ('jest.mock').
 *
 * @updatedAt  14-10-2026
 */


const crypto = require('crypto');
const fs = require('fs');
const jwt = require('jsonwebtoken');

jest.mock('../services/user-service');
const UserService = require('../services/user-service');
const { checkToken, checkUser, checkRole } = require('../middlewares/auth-middleware');
const { generateAccessToken } = require('../utils/token-util');
const { createResponse, getBody } = require('./helpers');


const user = { id: crypto.randomUUID(), role: 'customer' };

beforeEach(() => jest.clearAllMocks());


describe('checkToken', () => {
   test.each([
      ['sem o header Authorization', {}],
      ['com outro tipo de autenticação', { authorization: 'Basic YWRtaW46YWRtaW4=' }]
   ])('recusa um pedido %s (401)', (description, headers) => {
      const response = createResponse();
      const next = jest.fn();

      checkToken({ headers }, response, next);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(getBody(response).message).toBe('O token não foi enviado.');
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token inválido (401)', () => {
      const response = createResponse();
      const next = jest.fn();

      checkToken({ headers: { authorization: 'Bearer abc.def.ghi' } }, response, next);

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'O token é inválido.' });
      expect(next).not.toHaveBeenCalled();
   });

   test('recusa um token expirado, com uma mensagem própria (401)', () => {
      const privateKey = fs.readFileSync(process.env.JWT_PRIVATE_KEY_PATH);
      const token = jwt.sign({ role: 'customer' }, privateKey, { algorithm: 'RS256', subject: user.id, issuer: 'orbi-auth', expiresIn: -10 });
      const response = createResponse();
      const next = jest.fn();

      checkToken({ headers: { authorization: `Bearer ${token}` } }, response, next);

      expect(getBody(response).message).toBe('O token expirou.');
      expect(next).not.toHaveBeenCalled();
   });

   test('aceita um token válido e guarda o ID e o perfil em request.user', () => {
      const request = { headers: { authorization: `Bearer ${generateAccessToken(user)}` } };
      const response = createResponse();
      const next = jest.fn();

      checkToken(request, response, next);

      expect(next).toHaveBeenCalled();
      expect(request.user).toEqual({ id: user.id, role: 'customer' });
      expect(response.status).not.toHaveBeenCalled();
   });
});


describe('checkUser', () => {
   test.each([
      ['não existe', null],
      ['foi removido', { id: user.id, role: 'customer', isDeleted: true }]
   ])('recusa o pedido quando o utilizador %s (401)', async (description, userFound) => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: userFound });
      const response = createResponse();
      const next = jest.fn();

      await checkUser({ user: { id: user.id, role: 'customer' } }, response, next);

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'A sessão já não é válida.' });
      expect(next).not.toHaveBeenCalled();
   });

   test('troca request.user pelo utilizador atual (com o perfil que tem agora e não o do token)', async () => {
      const current = { id: user.id, name: 'Ana', email: 'ana@exemplo.pt', role: 'manager', isDeleted: false };
      UserService.selectOne_byUserId.mockResolvedValue({ value: current });
      const request = { user: { id: user.id, role: 'customer' } };
      const next = jest.fn();

      await checkUser(request, createResponse(), next);

      expect(UserService.selectOne_byUserId).toHaveBeenCalledWith(user.id);
      expect(request.user).toEqual(current);
      expect(next).toHaveBeenCalled();
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.selectOne_byUserId.mockRejectedValue(new Error('ligação recusada'));
      // o erro é escrito nos registos do servidor; aqui fica em silêncio, para não sujar o resultado dos testes
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();
      const next = jest.fn();

      await checkUser({ user: { id: user.id } }, response, next);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      expect(next).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'ligação recusada' }));
      consoleError.mockRestore();
   });
});


describe('checkRole', () => {
   test('deixa passar um perfil da lista', () => {
      const response = createResponse();
      const next = jest.fn();

      checkRole('admin', 'manager')({ user: { ...user, role: 'manager' } }, response, next);

      expect(next).toHaveBeenCalled();
      expect(response.status).not.toHaveBeenCalled();
   });

   test('recusa um perfil fora da lista (403)', () => {
      const response = createResponse();
      const next = jest.fn();

      checkRole('admin', 'manager')({ user: user }, response, next);

      expect(getBody(response)).toEqual({ status: 403, success: false, message: 'Não tem permissão para esta operação.' });
      expect(next).not.toHaveBeenCalled();
   });
});
