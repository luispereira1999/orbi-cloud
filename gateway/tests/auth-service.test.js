/**
 * Testes unitários dos pedidos à Autenticação ('services/auth-service.js').
 * O 'fetch' é substituído por uma versão falsa, por isso não há pedidos de rede.
 *
 * @updatedAt  15-10-2026
 */


const AuthService = require('../services/auth-service');
const { createKeyPair } = require('./helpers');


const firstKeys = createKeyPair('key-1');
const secondKeys = createKeyPair('key-2');

/**
 * Criar uma resposta falsa do 'fetch'.
 *
 * @param   Number  status  código HTTP
 * @param   Object  body    JSON da resposta
 * @return  Object: resposta com 'status', 'ok' e 'json()'
 */
function createFetchResponse(status, body) {
   return { status, ok: status >= 200 && status < 300, json: async () => body };
}

beforeEach(() => {
   AuthService.clearPublicKeys();
   global.fetch = jest.fn();
});

afterEach(() => jest.useRealTimers());


describe('getPublicKey', () => {
   test('pede as chaves ao JWKS uma vez e depois usa as guardadas', async () => {
      fetch.mockResolvedValue(createFetchResponse(200, { keys: [firstKeys.jwk] }));

      const first = await AuthService.getPublicKey('key-1');
      const second = await AuthService.getPublicKey('key-1');

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][0]).toBe(process.env.JWKS_URL);
      expect(first.value.equals(firstKeys.publicKey)).toBe(true);
      expect(second.value).toBe(first.value);
   });

   test('devolve null para um kid que o JWKS não tem', async () => {
      fetch.mockResolvedValue(createFetchResponse(200, { keys: [firstKeys.jwk] }));

      const publicKey = await AuthService.getPublicKey('outra-chave');

      expect(publicKey.value).toBeNull();
   });

   test('não volta a pedir o JWKS por um kid desconhecido antes de passarem 30 segundos', async () => {
      jest.useFakeTimers();
      fetch.mockResolvedValue(createFetchResponse(200, { keys: [firstKeys.jwk] }));

      await AuthService.getPublicKey('key-1');
      await AuthService.getPublicKey('outra-chave');
      jest.advanceTimersByTime(29 * 1000);
      await AuthService.getPublicKey('outra-chave');

      expect(fetch).toHaveBeenCalledTimes(1);
   });

   test('volta a pedir o JWKS por um kid desconhecido depois de 30 segundos (ex: as chaves foram trocadas)', async () => {
      jest.useFakeTimers();
      fetch
         .mockResolvedValueOnce(createFetchResponse(200, { keys: [firstKeys.jwk] }))
         .mockResolvedValueOnce(createFetchResponse(200, { keys: [secondKeys.jwk] }));

      await AuthService.getPublicKey('key-1');
      jest.advanceTimersByTime(30 * 1000);
      const publicKey = await AuthService.getPublicKey('key-2');

      expect(fetch).toHaveBeenCalledTimes(2);
      expect(publicKey.value.equals(secondKeys.publicKey)).toBe(true);
   });

   test('se a Autenticação ainda não tinha arrancado, tenta de novo no pedido seguinte', async () => {
      fetch
         .mockRejectedValueOnce(new TypeError('fetch failed'))
         .mockResolvedValueOnce(createFetchResponse(200, { keys: [firstKeys.jwk] }));

      await expect(AuthService.getPublicKey('key-1')).rejects.toThrow('fetch failed');
      const publicKey = await AuthService.getPublicKey('key-1');

      expect(fetch).toHaveBeenCalledTimes(2);
      expect(publicKey.value.equals(firstKeys.publicKey)).toBe(true);
   });

   test('lança um erro se o JWKS responder com um erro', async () => {
      fetch.mockResolvedValue(createFetchResponse(500, {}));

      await expect(AuthService.getPublicKey('key-1')).rejects.toThrow('O JWKS respondeu 500.');
   });
});


describe('getCurrentUser', () => {
   const authorization = 'Bearer token-de-teste';

   test('pede o /me com o mesmo header Authorization e devolve o utilizador', async () => {
      const user = { id: 'u1', role: 'customer' };
      fetch.mockResolvedValue(createFetchResponse(200, { status: 200, success: true, message: '', data: [user] }));

      const userFound = await AuthService.getCurrentUser(authorization);

      expect(fetch.mock.calls[0][0]).toBe(`${process.env.AUTH_SERVICE_URL}/api/users/me`);
      expect(fetch.mock.calls[0][1].headers.authorization).toBe(authorization);
      expect(userFound.value).toEqual(user);
   });

   test('devolve null quando o /me responde 401 (conta removida ou inexistente)', async () => {
      fetch.mockResolvedValue(createFetchResponse(401, { status: 401, success: false, message: 'A sessão já não é válida.' }));

      const userFound = await AuthService.getCurrentUser(authorization);

      expect(userFound.value).toBeNull();
   });

   test('lança um erro quando o /me responde com outro erro (ex: 500)', async () => {
      fetch.mockResolvedValue(createFetchResponse(500, {}));

      await expect(AuthService.getCurrentUser(authorization)).rejects.toThrow('respondeu 500');
   });
});
