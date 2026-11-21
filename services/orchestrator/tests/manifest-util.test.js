/**
 * Testes unitários da construção dos manifestos Kubernetes das ações.
 *
 * O namespace vem do 'tests/setup.js' (KUBERNETES_NAMESPACE=orbi).
 *
 * @updatedAt  21-11-2026
 */


const { buildManifest } = require('../utils/manifest-util');


describe('buildManifest: escalar', () => {
   test('constrói a alteração às réplicas do Deployment do componente', () => {
      expect(buildManifest({ action: 'scale', component: 'fleet', replicas: 4 })).toEqual({
         apiVersion: 'apps/v1',
         kind: 'Deployment',
         metadata: { name: 'fleet', namespace: 'orbi' },
         spec: { replicas: 4 }
      });
   });

   test.each(['gateway', 'auth', 'fleet'])('o Deployment tem o nome do componente (%s)', (component) => {
      expect(buildManifest({ action: 'scale', component: component, replicas: 2 }).metadata.name).toBe(component);
   });
});


describe('buildManifest: ações desconhecidas', () => {
   test('lança um erro (as regras de segurança já as deviam ter recusado)', () => {
      expect(() => buildManifest({ action: 'delete', component: 'fleet' })).toThrow('Não há manifesto para a ação \'delete\'.');
   });
});


describe('configuração', () => {
   const original = process.env.KUBERNETES_NAMESPACE;

   afterEach(() => {
      process.env.KUBERNETES_NAMESPACE = original;
   });

   test('não arranca sem o KUBERNETES_NAMESPACE', () => {
      delete process.env.KUBERNETES_NAMESPACE;

      expect(() => jest.isolateModules(() => require('../utils/manifest-util'))).toThrow('KUBERNETES_NAMESPACE');
   });

   test('o namespace vem da configuração', () => {
      process.env.KUBERNETES_NAMESPACE = 'outro';

      jest.isolateModules(() => {
         const { buildManifest: build } = require('../utils/manifest-util');

         expect(build({ action: 'scale', component: 'auth', replicas: 2 }).metadata.namespace).toBe('outro');
      });
   });
});
