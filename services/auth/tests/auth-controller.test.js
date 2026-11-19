/**
 * Testes unitários do registo, do login e do logout ('controllers/auth-controller.js').
 * A base de dados é substituída por uma versão falsa ('jest.mock').
 *
 * @updatedAt  14-10-2026
 */


const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

jest.mock('../services/user-service');
const UserService = require('../services/user-service');
const authController = require('../controllers/auth-controller');
const { createResponse, getBody } = require('./helpers');


const userId = crypto.randomUUID();
const savedUser = { id: userId, name: 'Ana Martins', email: 'ana@exemplo.pt', role: 'customer', isDeleted: false };
const validBody = { name: '  Ana Martins  ', email: '  ANA@Exemplo.pt ', password: 'Orbi2026!' };

beforeEach(() => jest.clearAllMocks());


describe('signup', () => {
   test('recusa um registo sem campos, com uma mensagem por campo (400)', async () => {
      const response = createResponse();

      await authController.signup({ body: {} }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O nome não foi preenchido. | O email não foi preenchido. | A palavra-passe não foi preenchida.');
      expect(UserService.insertOne).not.toHaveBeenCalled();
   });

   test.each([
      ['um email inválido', { email: 'ana@exemplo' }, 'O email não é válido.'],
      ['uma palavra-passe curta', { password: 'Ab1!' }, 'A palavra-passe deve ter no mínimo 6 caracteres.'],
      ['uma palavra-passe longa', { password: 'Ab1!' + 'a'.repeat(47) }, 'A palavra-passe deve ter no máximo 50 caracteres.'],
      ['uma palavra-passe fraca', { password: 'abcdefgh' }, 'A palavra-passe deve ter pelo menos uma letra maiúscula, uma letra minúscula, um caracter especial e um número.'],
      ['um nome só com espaços', { name: '   ' }, 'O nome não foi preenchido.'],
      ['um nome com mais de 100 caracteres', { name: 'a'.repeat(101) }, 'O nome deve ter no máximo 100 caracteres.']
   ])('recusa %s (400)', async (description, changes, message) => {
      const response = createResponse();

      await authController.signup({ body: { ...validBody, ...changes } }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe(message);
   });

   test('recusa um email que já existe, mesmo de um utilizador removido (409)', async () => {
      UserService.selectOne_byEmail.mockResolvedValue({ value: { ...savedUser, isDeleted: true } });
      const response = createResponse();

      await authController.signup({ body: validBody }, response);

      expect(getBody(response)).toEqual({ status: 409, success: false, message: 'Este email já está registado.' });
      expect(UserService.insertOne).not.toHaveBeenCalled();
   });

   test('recusa dois registos ao mesmo tempo com o mesmo email (ER_DUP_ENTRY → 409)', async () => {
      UserService.selectOne_byEmail.mockResolvedValue({ value: null });
      UserService.insertOne.mockRejectedValue(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
      const response = createResponse();

      await authController.signup({ body: validBody }, response);

      expect(response.status).toHaveBeenCalledWith(409);
   });

   test('regista o utilizador com o nome sem espaços, o email em minúsculas e a palavra-passe encriptada (201)', async () => {
      UserService.selectOne_byEmail.mockResolvedValue({ value: null });
      UserService.insertOne.mockResolvedValue({ value: userId });
      UserService.selectOne_byUserId.mockResolvedValue({ value: savedUser });
      const response = createResponse();

      await authController.signup({ body: { ...validBody, role: 'admin' } }, response);

      const [name, email, hash] = UserService.insertOne.mock.calls[0];
      expect(name).toBe('Ana Martins');
      expect(email).toBe('ana@exemplo.pt');
      expect(hash).not.toBe('Orbi2026!');
      expect(await bcrypt.compare('Orbi2026!', hash)).toBe(true);

      // o perfil enviado no body é ignorado: o 'insertOne' nem o recebe
      expect(UserService.insertOne.mock.calls[0]).toHaveLength(3);

      const body = getBody(response);
      expect(body.status).toBe(201);
      expect(body.data).toEqual([savedUser]);
      expect(jwt.decode(body.token).sub).toBe(userId);
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.selectOne_byEmail.mockRejectedValue(new Error('ligação recusada'));
      // o erro é escrito nos registos do servidor; aqui fica em silêncio, para não sujar o resultado dos testes
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();

      await authController.signup({ body: validBody }, response);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'ligação recusada' }));
      consoleError.mockRestore();
   });
});


describe('login', () => {
   let hash;
   beforeAll(async () => { hash = await bcrypt.hash('Orbi2026!', 4); });

   test('recusa um login sem campos (400)', async () => {
      const response = createResponse();

      await authController.login({ body: {} }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O email não foi preenchido. | A palavra-passe não foi preenchida.');
   });

   test('recusa um email inexistente ou removido (401)', async () => {
      UserService.selectOne_password_byEmail.mockResolvedValue({ value: null });
      const response = createResponse();

      await authController.login({ body: { email: 'ana@exemplo.pt', password: 'Orbi2026!' } }, response);

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'Email ou palavra-passe incorretos.' });
   });

   test('recusa uma palavra-passe errada, com a mesma mensagem (401)', async () => {
      UserService.selectOne_password_byEmail.mockResolvedValue({ value: hash });
      const response = createResponse();

      await authController.login({ body: { email: 'ana@exemplo.pt', password: 'Errada2026!' } }, response);

      expect(getBody(response)).toEqual({ status: 401, success: false, message: 'Email ou palavra-passe incorretos.' });
   });

   test('inicia a sessão com o email em minúsculas e devolve o utilizador e o token (200)', async () => {
      UserService.selectOne_password_byEmail.mockResolvedValue({ value: hash });
      UserService.selectOne_byEmail.mockResolvedValue({ value: savedUser });
      const response = createResponse();

      await authController.login({ body: { email: ' ANA@Exemplo.pt ', password: 'Orbi2026!' } }, response);

      expect(UserService.selectOne_password_byEmail).toHaveBeenCalledWith('ana@exemplo.pt');
      const body = getBody(response);
      expect(body.status).toBe(200);
      expect(body.data).toEqual([savedUser]);
      expect(jwt.decode(body.token)).toMatchObject({ sub: userId, role: 'customer' });
   });
});


describe('logout', () => {
   test('responde 200 sem dados nem token', async () => {
      const response = createResponse();

      await authController.logout({ user: savedUser }, response);

      expect(getBody(response)).toMatchObject({ status: 200, success: true, data: [] });
      expect(getBody(response).token).toBeUndefined();
   });
});
