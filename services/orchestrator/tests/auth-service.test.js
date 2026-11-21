/**
 * Testes unitários do pedido das chaves públicas (JWKS) à Autenticação.
 *
 * O 'fetch' é substituído por um falso: não há rede.
 *
 * @updatedAt  21-11-2026
 */


const crypto = require('crypto');


const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };


/**
 * Carregar o 'auth-service' do zero, sem as chaves guardadas em memória por outros testes.
 *
 * @return  Object: o módulo 'auth-service'
 */
function loadAuthService() {
   let service;
   jest.isolateModules(() => {
      service = require('../services/auth-service');
   });
   return service;
}

/**
 * Substituir o 'fetch' por um falso, que responde com as chaves indicadas.
 *
 * @param   Array  keys  chaves públicas no formato JWK
 * @return  void
 */
function mockJwks(keys) {
   global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ keys }) });
}


describe('getPublicKey', () => {
   afterEach(() => {
      jest.restoreAllMocks();
   });

   test('pede o JWKS e devolve a chave com o kid pedido', async () => {
      mockJwks([jwk]);

      const result = await loadAuthService().getPublicKey('k1');

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(global.fetch.mock.calls[0][0]).toBe(process.env.JWKS_URL);
      expect(result.value.type).toBe('public');
   });

   test('guarda as chaves em memória: o segundo pedido não volta à Autenticação', async () => {
      mockJwks([jwk]);
      const service = loadAuthService();

      await service.getPublicKey('k1');
      await service.getPublicKey('k1');

      expect(global.fetch).toHaveBeenCalledTimes(1);
   });

   test('um kid desconhecido devolve null e não repete o pedido antes de passarem 30 segundos', async () => {
      mockJwks([jwk]);
      const service = loadAuthService();

      await service.getPublicKey('k1');
      const result = await service.getPublicKey('inventado');
      await service.getPublicKey('inventado');

      expect(result.value).toBeNull();
      expect(global.fetch).toHaveBeenCalledTimes(1);
   });

   test('um kid desconhecido volta a pedir o JWKS depois de passarem 30 segundos', async () => {
      mockJwks([jwk]);
      const service = loadAuthService();
      const now = Date.now();
      const dateNow = jest.spyOn(Date, 'now');

      dateNow.mockReturnValue(now);
      await service.getPublicKey('k1');

      dateNow.mockReturnValue(now + 31 * 1000);
      await service.getPublicKey('inventado');

      expect(global.fetch).toHaveBeenCalledTimes(2);
   });

   test('se a Autenticação responder com um erro, lança um erro', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 });

      await expect(loadAuthService().getPublicKey('k1')).rejects.toThrow('O JWKS respondeu 500.');
   });
});
