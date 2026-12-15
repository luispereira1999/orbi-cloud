/**
 * Testes unitários da rota opcional do Orquestrador no mapa de encaminhamento ('config/routes-config.js').
 *
 * @updatedAt  15-12-2026
 */


// o 'http-proxy-middleware' é um módulo ES, que o Jest não carrega nesta versão do Node
jest.mock('http-proxy-middleware', () => ({ createProxyMiddleware: jest.fn(options => options) }));


/**
 * Carregar o mapa de encaminhamento e o proxy com as variáveis de ambiente dadas.
 *
 * @param   Object  variables  variáveis do Orquestrador (ex: { ORCHESTRATOR_SERVICE_URL: 'http://orchestrator.test:3005' })
 * @return  Object: { config, proxy, createProxyMiddleware }
 */
function load(variables) {
   delete process.env.ORCHESTRATOR_SERVICE_URL;
   delete process.env.ORCHESTRATOR_TIMEOUT_MS;
   Object.assign(process.env, variables);
   jest.resetModules();

   return {
      config: require('../config/routes-config'),
      proxy: require('../middlewares/proxy-middleware')
   };
}

const variables = { ORCHESTRATOR_SERVICE_URL: 'http://orchestrator.test:3005', ORCHESTRATOR_TIMEOUT_MS: '130000' };


describe('rota do Orquestrador', () => {
   test('sem o endereço, o gateway arranca e não tem a rota', () => {
      const { config } = load({});

      expect(config.findService('/api/orchestrator/plan')).toBeNull();
   });

   test('com o endereço, encaminha /api/orchestrator, que exige token', () => {
      const { config } = load(variables);

      expect(config.findService('/api/orchestrator/plan').id).toBe('orchestrator');
      expect(config.findService('/api/orchestrator/apply').target).toBe('http://orchestrator.test:3005');
      expect(config.isPublicRoute('POST', '/api/orchestrator/plan')).toBe(false);
   });

   test('o Orquestrador tem um tempo de espera próprio e os outros o PROXY_TIMEOUT_MS', () => {
      const { config, proxy } = load(variables);
      const [auth] = config.services;

      expect(proxy.createServiceProxy(config.findService('/api/orchestrator/plan')).proxyTimeout).toBe(130000);
      expect(proxy.createServiceProxy(auth).proxyTimeout).toBe(10000);
   });

   test.each([undefined, '0', 'muito'])('não arranca com o endereço e o tempo de espera %s', (timeout) => {
      const invalid = { ORCHESTRATOR_SERVICE_URL: variables.ORCHESTRATOR_SERVICE_URL };
      if (timeout !== undefined)
         invalid.ORCHESTRATOR_TIMEOUT_MS = timeout;

      expect(() => load(invalid)).toThrow('ORCHESTRATOR_TIMEOUT_MS');
   });
});
