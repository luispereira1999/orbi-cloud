/**
 * Testes unitários das regras de segurança que dependem do estado do cluster.
 *
 * O 'kubernetes-service' é substituído por um falso: não há cluster.
 *
 * @updatedAt  22-11-2026
 */


jest.mock('../services/kubernetes-service', () => ({ hasHpa: jest.fn() }));

const KubernetesService = require('../services/kubernetes-service');
const { checkClusterRules } = require('../services/cluster-rules-service');


describe('checkClusterRules: escalar', () => {
   test.each([
      ['gateway', 'A API Gateway'],
      ['auth', 'A Autenticação'],
      ['fleet', 'A Frota']
   ])('recusa escalar à mão o componente %s com HPA', async (component, name) => {
      KubernetesService.hasHpa.mockResolvedValue({ value: true });

      const result = await checkClusterRules({ action: 'scale', component: component, replicas: 3 });

      expect(KubernetesService.hasHpa).toHaveBeenCalledWith(component);
      expect(result.value).toEqual({ allowed: false, reason: `${name} tem escalamento automático (HPA). Altere o HPA em vez das réplicas.` });
   });

   test('permite escalar um componente sem HPA', async () => {
      KubernetesService.hasHpa.mockResolvedValue({ value: false });

      const result = await checkClusterRules({ action: 'scale', component: 'fleet', replicas: 3 });

      expect(result.value).toEqual({ allowed: true });
   });
});
