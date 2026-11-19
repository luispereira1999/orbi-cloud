/**
 * Testes unitários dos dados do próprio utilizador ('controllers/user-controller.js').
 * A base de dados é substituída por uma versão falsa ('jest.mock').
 *
 * @updatedAt  19-11-2026
 */


const crypto = require('crypto');
const bcrypt = require('bcryptjs');

jest.mock('../services/user-service');
const UserService = require('../services/user-service');
const userController = require('../controllers/user-controller');
const { createResponse, getBody } = require('./helpers');


const userId = crypto.randomUUID();
const currentUser = { id: userId, name: 'Ana Martins', email: 'ana@exemplo.pt', role: 'customer', isDeleted: false };
const validBody = { name: '  Ana Sousa  ', email: '  ANA.SOUSA@Exemplo.pt ' };

beforeEach(() => {
   jest.clearAllMocks();
});


describe('getUsers', () => {
   const admin = { ...currentUser, role: 'admin' };
   const manager = { ...currentUser, role: 'manager' };
   const ids = [crypto.randomUUID(), crypto.randomUUID()];

   test('o administrador pesquisa por email em todos os perfis, em minúsculas e sem espaços (200)', async () => {
      UserService.selectAll_byEmail.mockResolvedValue({ value: [currentUser] });
      const response = createResponse();

      await userController.getUsers({ query: { email: ' ANA ' }, user: admin }, response);

      expect(UserService.selectAll_byEmail).toHaveBeenCalledWith('ana', null);
      expect(getBody(response)).toMatchObject({ status: 200, success: true, data: [currentUser] });
   });

   test('o gestor só pesquisa clientes', async () => {
      UserService.selectAll_byEmail.mockResolvedValue({ value: [] });
      const response = createResponse();

      await userController.getUsers({ query: { email: 'ana' }, user: manager }, response);

      expect(UserService.selectAll_byEmail).toHaveBeenCalledWith('ana', 'customer');
      expect(getBody(response)).toMatchObject({ status: 200, data: [] });
   });

   test('sem filtros, devolve todos (pesquisa com um email vazio)', async () => {
      UserService.selectAll_byEmail.mockResolvedValue({ value: [] });
      const response = createResponse();

      await userController.getUsers({ query: {}, user: admin }, response);

      expect(UserService.selectAll_byEmail).toHaveBeenCalledWith('', null);
   });

   test('com ids, devolve esses utilizadores de qualquer perfil, mesmo para o gestor (200)', async () => {
      UserService.selectAll_byUserIds.mockResolvedValue({ value: [currentUser] });
      const response = createResponse();

      await userController.getUsers({ query: { ids: ` ${ids[0]}, ${ids[1]},` }, user: manager }, response);

      expect(UserService.selectAll_byUserIds).toHaveBeenCalledWith(ids);
      expect(UserService.selectAll_byEmail).not.toHaveBeenCalled();
      expect(response.status).toHaveBeenCalledWith(200);
   });

   test.each([
      ['o email e os ids ao mesmo tempo', { email: 'ana', ids: ids.join(',') }, 'Só se pode pesquisar por email ou por ids, não pelos dois.'],
      ['ids vazios', { ids: ' , ' }, 'Os ids não foram preenchidos.'],
      ['um id que não é um UUID', { ids: `${ids[0]},123` }, 'Os ids não são válidos.'],
      ['mais de 100 ids', { ids: Array.from({ length: 101 }, () => crypto.randomUUID()).join(',') }, 'Só se podem pedir 100 ids de cada vez.'],
      ['um email com mais de 255 caracteres', { email: 'a'.repeat(256) }, 'O email deve ter no máximo 255 caracteres.']
   ])('recusa %s (400)', async (description, query, message) => {
      const response = createResponse();

      await userController.getUsers({ query: query, user: admin }, response);

      expect(getBody(response)).toEqual({ status: 400, success: false, message: message });
      expect(UserService.selectAll_byEmail).not.toHaveBeenCalled();
      expect(UserService.selectAll_byUserIds).not.toHaveBeenCalled();
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.selectAll_byEmail.mockRejectedValue(new Error('ligação recusada'));
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();

      await userController.getUsers({ query: {}, user: admin }, response);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      consoleError.mockRestore();
   });
});


// as duas operações do administrador têm as mesmas recusas, por isso testam-se juntas
describe.each([
   ['updateUserRole', { role: 'manager' }, 'Perfil alterado com sucesso!'],
   ['deleteUser', {}, 'Utilizador removido com sucesso!']
])('%s', (operation, body, successMessage) => {
   const admin = { ...currentUser, id: crypto.randomUUID(), role: 'admin' };
   const createRequest = (userId) => ({ params: { userId: userId }, body: body, user: admin });

   beforeEach(() => {
      UserService.selectCount_byRole.mockResolvedValue({ value: 2 });
      UserService.updateOne_role_byUserId.mockResolvedValue({ value: 1 });
      UserService.deleteOne_byUserId.mockResolvedValue({ value: 1 });
   });

   test('recusa um ID que não é um UUID (400)', async () => {
      const response = createResponse();

      await userController[operation](createRequest('123'), response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toContain('O ID do utilizador não é válido.');
      expect(UserService.selectOne_byUserId).not.toHaveBeenCalled();
   });

   test('recusa um utilizador que não existe (404)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: null });
      const response = createResponse();

      await userController[operation](createRequest(userId), response);

      expect(getBody(response)).toEqual({ status: 404, success: false, message: 'O utilizador não existe.' });
   });

   test('recusa um utilizador removido (409)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: { ...currentUser, isDeleted: true } });
      const response = createResponse();

      await userController[operation](createRequest(userId), response);

      expect(response.status).toHaveBeenCalledWith(409);
      expect(UserService.updateOne_role_byUserId).not.toHaveBeenCalled();
      expect(UserService.deleteOne_byUserId).not.toHaveBeenCalled();
   });

   test('recusa o último administrador, mesmo que seja o próprio (409)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: admin });
      UserService.selectCount_byRole.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await userController[operation](createRequest(admin.id), response);

      expect(UserService.selectCount_byRole).toHaveBeenCalledWith('admin');
      expect(getBody(response)).toEqual({ status: 409, success: false, message: 'Tem de existir pelo menos um administrador.' });
      expect(UserService.updateOne_role_byUserId).not.toHaveBeenCalled();
      expect(UserService.deleteOne_byUserId).not.toHaveBeenCalled();
   });

   test('aceita um administrador quando há outros (200)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: admin });
      const response = createResponse();

      await userController[operation](createRequest(admin.id), response);

      expect(getBody(response)).toMatchObject({ status: 200, success: true, message: successMessage });
   });

   test('aceita um cliente sem contar os administradores (200)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: currentUser });
      const response = createResponse();

      await userController[operation](createRequest(userId), response);

      expect(UserService.selectCount_byRole).not.toHaveBeenCalled();
      expect(getBody(response)).toMatchObject({ status: 200, success: true, message: successMessage });
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.selectOne_byUserId.mockRejectedValue(new Error('ligação recusada'));
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();

      await userController[operation](createRequest(userId), response);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      consoleError.mockRestore();
   });
});


describe('updateUserRole', () => {
   const admin = { ...currentUser, id: crypto.randomUUID(), role: 'admin' };
   const createRequest = (body) => ({ params: { userId: userId }, body: body, user: admin });

   test.each([
      ['sem perfil', {}, 'O perfil não foi preenchido.'],
      ['com um perfil que não existe', { role: 'vehicle' }, 'O perfil tem de ser um destes: customer, manager, admin.']
   ])('recusa um pedido %s (400)', async (description, body, message) => {
      const response = createResponse();

      await userController.updateUserRole(createRequest(body), response);

      expect(getBody(response)).toEqual({ status: 400, success: false, message: message });
   });

   test('não muda nada se o perfil já for esse (200)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: currentUser });
      const response = createResponse();

      await userController.updateUserRole(createRequest({ role: 'customer' }), response);

      expect(UserService.updateOne_role_byUserId).not.toHaveBeenCalled();
      expect(getBody(response)).toMatchObject({ status: 200, data: [currentUser] });
   });

   test('muda o perfil e devolve o utilizador alterado (200)', async () => {
      const updatedUser = { ...currentUser, role: 'manager' };
      UserService.selectOne_byUserId.mockResolvedValueOnce({ value: currentUser }).mockResolvedValueOnce({ value: updatedUser });
      UserService.updateOne_role_byUserId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await userController.updateUserRole(createRequest({ role: 'manager' }), response);

      expect(UserService.updateOne_role_byUserId).toHaveBeenCalledWith(userId, 'manager');
      expect(getBody(response)).toMatchObject({ status: 200, data: [updatedUser] });
   });
});


describe('deleteUser', () => {
   test('remove o utilizador com soft delete (200)', async () => {
      UserService.selectOne_byUserId.mockResolvedValue({ value: currentUser });
      UserService.deleteOne_byUserId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await userController.deleteUser({ params: { userId: userId }, user: currentUser }, response);

      expect(UserService.deleteOne_byUserId).toHaveBeenCalledWith(userId);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'Utilizador removido com sucesso!', data: [] });
   });
});


describe('deleteMe', () => {
   const request = { user: currentUser };

   test('remove a própria conta com soft delete (200)', async () => {
      UserService.deleteOne_byUserId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await userController.deleteMe(request, response);

      expect(UserService.deleteOne_byUserId).toHaveBeenCalledWith(userId);
      expect(getBody(response)).toEqual({ status: 200, success: true, message: 'Conta removida com sucesso!', data: [] });
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.deleteOne_byUserId.mockRejectedValue(new Error('ligação recusada'));
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();

      await userController.deleteMe(request, response);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      consoleError.mockRestore();
   });
});


describe('getMe', () => {
   test('devolve o utilizador do pedido (200)', async () => {
      const response = createResponse();

      await userController.getMe({ user: currentUser }, response);

      expect(getBody(response)).toMatchObject({ status: 200, success: true, data: [currentUser] });
   });
});


describe('updateMe', () => {
   test('recusa um pedido sem campos, com uma mensagem por campo (400)', async () => {
      const response = createResponse();

      await userController.updateMe({ body: {}, user: currentUser }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('O nome não foi preenchido. | O email não foi preenchido.');
      expect(UserService.updateOne_byUserId).not.toHaveBeenCalled();
   });

   test.each([
      ['só o nome', { email: undefined }, 'O email não foi preenchido.'],
      ['só o email', { name: undefined }, 'O nome não foi preenchido.'],
      ['um nome só com espaços', { name: '   ' }, 'O nome não foi preenchido.'],
      ['um nome com mais de 100 caracteres', { name: 'a'.repeat(101) }, 'O nome deve ter no máximo 100 caracteres.'],
      ['um email inválido', { email: 'ana@exemplo' }, 'O email não é válido.'],
      ['um email com mais de 255 caracteres', { email: 'a'.repeat(250) + '@exemplo.pt' }, 'O email deve ter no máximo 255 caracteres.']
   ])('recusa %s (400)', async (description, changes, message) => {
      const response = createResponse();

      await userController.updateMe({ body: { ...validBody, ...changes }, user: currentUser }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe(message);
      expect(UserService.updateOne_byUserId).not.toHaveBeenCalled();
   });

   test('recusa o email de outro utilizador, mesmo removido (409)', async () => {
      UserService.selectOne_byEmail.mockResolvedValue({ value: { id: crypto.randomUUID(), isDeleted: true } });
      const response = createResponse();

      await userController.updateMe({ body: validBody, user: currentUser }, response);

      expect(getBody(response)).toEqual({ status: 409, success: false, message: 'Este email já está registado.' });
      expect(UserService.updateOne_byUserId).not.toHaveBeenCalled();
   });

   test('recusa dois pedidos ao mesmo tempo com o mesmo email (ER_DUP_ENTRY → 409)', async () => {
      UserService.selectOne_byEmail.mockResolvedValue({ value: null });
      UserService.updateOne_byUserId.mockRejectedValue(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
      const response = createResponse();

      await userController.updateMe({ body: validBody, user: currentUser }, response);

      expect(response.status).toHaveBeenCalledWith(409);
   });

   test('aceita o próprio email, mesmo escrito de outra forma (200)', async () => {
      UserService.selectOne_byEmail.mockResolvedValue({ value: currentUser });
      UserService.updateOne_byUserId.mockResolvedValue({ value: 1 });
      UserService.selectOne_byUserId.mockResolvedValue({ value: currentUser });
      const response = createResponse();

      await userController.updateMe({ body: { name: 'Ana Martins', email: ' ANA@exemplo.pt' }, user: currentUser }, response);

      expect(UserService.updateOne_byUserId).toHaveBeenCalledWith(userId, 'Ana Martins', 'ana@exemplo.pt');
      expect(response.status).toHaveBeenCalledWith(200);
   });

   test('altera com o nome sem espaços e o email em minúsculas, e ignora os outros campos (200)', async () => {
      const updatedUser = { ...currentUser, name: 'Ana Sousa', email: 'ana.sousa@exemplo.pt' };
      UserService.selectOne_byEmail.mockResolvedValue({ value: null });
      UserService.updateOne_byUserId.mockResolvedValue({ value: 1 });
      UserService.selectOne_byUserId.mockResolvedValue({ value: updatedUser });
      const response = createResponse();

      const body = { ...validBody, role: 'admin', password: 'Nova2026!', isDeleted: true };
      await userController.updateMe({ body: body, user: currentUser }, response);

      // o 'updateOne_byUserId' só recebe o ID, o nome e o email
      expect(UserService.updateOne_byUserId.mock.calls[0]).toEqual([userId, 'Ana Sousa', 'ana.sousa@exemplo.pt']);
      expect(UserService.selectOne_byUserId).toHaveBeenCalledWith(userId);

      const responseBody = getBody(response);
      expect(responseBody).toMatchObject({ status: 200, success: true, message: 'Dados alterados com sucesso!', data: [updatedUser] });
      expect(responseBody.token).toBeUndefined();
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.selectOne_byEmail.mockRejectedValue(new Error('ligação recusada'));
      // o erro é escrito nos registos do servidor; aqui fica em silêncio, para não sujar o resultado dos testes
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();

      await userController.updateMe({ body: validBody, user: currentUser }, response);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'ligação recusada' }));
      consoleError.mockRestore();
   });
});


describe('updateMyPassword', () => {
   const validPasswords = { currentPassword: 'Orbi2026!', newPassword: 'Nova2026!' };
   let hash;
   beforeAll(async () => { hash = await bcrypt.hash('Orbi2026!', 4); });

   test('recusa um pedido sem campos, com uma mensagem por campo (400)', async () => {
      const response = createResponse();

      await userController.updateMyPassword({ body: {}, user: currentUser }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('A palavra-passe atual não foi preenchida. | A palavra-passe nova não foi preenchida.');
      expect(UserService.updateOne_password_byUserId).not.toHaveBeenCalled();
   });

   test.each([
      ['uma palavra-passe nova curta', 'Ab1!', 'A palavra-passe nova deve ter no mínimo 6 caracteres.'],
      ['uma palavra-passe nova longa', 'Ab1!' + 'a'.repeat(47), 'A palavra-passe nova deve ter no máximo 50 caracteres.'],
      ['uma palavra-passe nova fraca', 'abcdefgh', 'A palavra-passe nova deve ter pelo menos uma letra maiúscula, uma letra minúscula, um caracter especial e um número.']
   ])('recusa %s (400)', async (description, newPassword, message) => {
      const response = createResponse();

      await userController.updateMyPassword({ body: { ...validPasswords, newPassword: newPassword }, user: currentUser }, response);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe(message);
      expect(UserService.updateOne_password_byUserId).not.toHaveBeenCalled();
   });

   test('recusa uma palavra-passe atual errada (400, e não 401)', async () => {
      UserService.selectOne_password_byUserId.mockResolvedValue({ value: hash });
      const response = createResponse();

      await userController.updateMyPassword({ body: { ...validPasswords, currentPassword: 'Errada2026!' }, user: currentUser }, response);

      expect(getBody(response)).toEqual({ status: 400, success: false, message: 'A palavra-passe atual está errada.' });
      expect(UserService.updateOne_password_byUserId).not.toHaveBeenCalled();
   });

   test('guarda a palavra-passe nova encriptada (200)', async () => {
      UserService.selectOne_password_byUserId.mockResolvedValue({ value: hash });
      UserService.updateOne_password_byUserId.mockResolvedValue({ value: 1 });
      const response = createResponse();

      await userController.updateMyPassword({ body: validPasswords, user: currentUser }, response);

      expect(UserService.selectOne_password_byUserId).toHaveBeenCalledWith(userId);
      const [savedUserId, savedHash] = UserService.updateOne_password_byUserId.mock.calls[0];
      expect(savedUserId).toBe(userId);
      expect(savedHash).not.toBe('Nova2026!');
      expect(await bcrypt.compare('Nova2026!', savedHash)).toBe(true);

      expect(getBody(response)).toMatchObject({ status: 200, success: true, message: 'Palavra-passe alterada com sucesso!', data: [] });
      expect(getBody(response).token).toBeUndefined();
   });

   test('responde 500 sem mostrar o erro da base de dados', async () => {
      UserService.selectOne_password_byUserId.mockRejectedValue(new Error('ligação recusada'));
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = createResponse();

      await userController.updateMyPassword({ body: validPasswords, user: currentUser }, response);

      expect(getBody(response)).toEqual({ status: 500, success: false, message: 'Ocorreu um erro no servidor.' });
      consoleError.mockRestore();
   });
});
