/**
 * Testes unitários dos passos que validam e aplicam uma ação (comuns ao '/plan' e ao '/apply').
 *
 * O cluster é substituído por um falso ('kubernetes-service' e 'cluster-rules-service').
 * As regras sem rede ('guardrails-util') e o manifesto ('manifest-util') são os verdadeiros.
 *
 * @updatedAt  22-11-2026
 */


jest.mock('../services/kubernetes-service', () => ({ getReplicas: jest.fn(), applyManifest: jest.fn() }));
jest.mock('../services/cluster-rules-service', () => ({ checkClusterRules: jest.fn() }));

const KubernetesService = require('../services/kubernetes-service');
const ClusterRulesService = require('../services/cluster-rules-service');
const { checkPlan, applyPlan } = require('../services/plan-service');


const action = { action: 'scale', component: 'fleet', replicas: 3 };
const manifest = { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'fleet', namespace: 'orbi' }, spec: { replicas: 3 } };

/**
 * Criar um erro como os do cliente do Kubernetes, com o código HTTP.
 *
 * @param   Number  code  código HTTP (ex: 403)
 * @return  Error: o erro criado
 */
function apiError(code) {
   const error = new Error(`HTTP-Code: ${code}`);
   error.code = code;
   return error;
}


describe('checkPlan', () => {
   beforeEach(() => {
      ClusterRulesService.checkClusterRules.mockResolvedValue({ value: { allowed: true } });
      KubernetesService.getReplicas.mockResolvedValue({ value: 1 });
      KubernetesService.applyManifest.mockResolvedValue({ value: {} });
   });

   test('uma ação permitida devolve o manifesto, o valor atual e o novo, depois do dry-run', async () => {
      const result = await checkPlan(action);

      expect(result.value).toEqual({ allowed: true, manifest: manifest, currentValue: 1, newValue: 3 });
      expect(KubernetesService.getReplicas).toHaveBeenCalledWith('fleet');
      expect(KubernetesService.applyManifest).toHaveBeenCalledWith(manifest, true);
   });

   test('uma ação recusada pelas regras sem rede não pergunta nada ao cluster', async () => {
      const result = await checkPlan({ action: 'scale', component: 'fleet', replicas: 50 });

      expect(result.value).toEqual({ allowed: false, reason: 'O número de réplicas tem de estar entre 1 e 5.' });
      expect(ClusterRulesService.checkClusterRules).not.toHaveBeenCalled();
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('uma ação recusada pelas regras do cluster (HPA) não faz o dry-run', async () => {
      ClusterRulesService.checkClusterRules.mockResolvedValue({ value: { allowed: false, reason: 'A Frota tem escalamento automático (HPA). Altere o HPA em vez das réplicas.' } });

      const result = await checkPlan(action);

      expect(result.value.allowed).toBe(false);
      expect(result.value.reason).toMatch('HPA');
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('recusa se o Deployment não existir no cluster', async () => {
      KubernetesService.getReplicas.mockResolvedValue({ value: null });

      const result = await checkPlan(action);

      expect(result.value).toEqual({ allowed: false, reason: 'O componente \'fleet\' não existe no cluster.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('recusa se o cluster recusar o dry-run (ex: sem permissão)', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      KubernetesService.applyManifest.mockRejectedValue(apiError(403));

      const result = await checkPlan(action);

      expect(result.value).toEqual({ allowed: false, reason: 'O cluster recusou a alteração no ensaio (dry-run).' });
   });

   test('sem ligação ao cluster, o erro passa (para o controller responder 503)', async () => {
      const error = new Error('sem ligação');
      error.name = 'ClusterUnavailableError';
      KubernetesService.applyManifest.mockRejectedValue(error);

      await expect(checkPlan(action)).rejects.toMatchObject({ name: 'ClusterUnavailableError' });
   });
});


describe('applyPlan', () => {
   beforeEach(() => {
      ClusterRulesService.checkClusterRules.mockResolvedValue({ value: { allowed: true } });
      KubernetesService.getReplicas.mockResolvedValue({ value: 1 });
      KubernetesService.applyManifest.mockResolvedValue({ value: {} });
   });

   test('faz o dry-run e depois aplica a sério', async () => {
      const result = await applyPlan(action);

      expect(result.value.allowed).toBe(true);
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(1, manifest, true);
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(2, manifest, false);
   });

   test('uma ação recusada não é aplicada', async () => {
      const result = await applyPlan({ action: 'scale', component: 'orchestrator', replicas: 2 });

      expect(result.value.allowed).toBe(false);
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('um erro do cluster ao aplicar a sério passa (para o controller responder 502)', async () => {
      KubernetesService.applyManifest
         .mockResolvedValueOnce({ value: {} })
         .mockRejectedValueOnce(apiError(500));

      await expect(applyPlan(action)).rejects.toMatchObject({ code: 500 });
   });
});
