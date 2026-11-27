/**
 * Testes unitários dos pedidos ao cluster (cliente oficial do Kubernetes).
 *
 * O cliente é substituído por um falso: não há cluster.
 * O namespace vem do 'tests/setup.js' (KUBERNETES_NAMESPACE=orbi).
 *
 * @updatedAt  27-11-2026
 */


// funções falsas do cliente, partilhadas pelos testes
const mockApi = {
   readNamespacedDeployment: jest.fn(),
   listNamespacedHorizontalPodAutoscaler: jest.fn(),
   patch: jest.fn(),
   deleteNamespacedHorizontalPodAutoscaler: jest.fn(),
   loadFromCluster: jest.fn(),
   loadFromDefault: jest.fn()
};

jest.mock('@kubernetes/client-node', () => ({
   KubeConfig: class {
      loadFromCluster() { mockApi.loadFromCluster(); }
      loadFromDefault() { mockApi.loadFromDefault(); }
      makeApiClient() { return mockApi; }
   },
   AppsV1Api: class {},
   AutoscalingV2Api: class {},
   KubernetesObjectApi: { makeApiClient: () => mockApi },
   PatchStrategy: { ServerSideApply: 'application/apply-patch+yaml' }
}));


/**
 * Carregar o 'kubernetes-service' do zero (para testar a escolha da autenticação no arranque).
 *
 * @return  Object: o módulo 'kubernetes-service'
 */
function loadService() {
   let service;
   jest.isolateModules(() => {
      service = require('../services/kubernetes-service');
   });
   return service;
}

/**
 * Criar um erro como os do cliente do Kubernetes, com o código HTTP.
 *
 * @param   Number  code  código HTTP (ex: 404)
 * @return  Error: o erro criado
 */
function apiError(code) {
   const error = new Error(`HTTP-Code: ${code}`);
   error.code = code;
   return error;
}


describe('autenticação no cluster', () => {
   afterEach(() => {
      delete process.env.KUBERNETES_SERVICE_HOST;
   });

   test('dentro de um pod usa a ServiceAccount', () => {
      process.env.KUBERNETES_SERVICE_HOST = '10.96.0.1';

      loadService();

      expect(mockApi.loadFromCluster).toHaveBeenCalledTimes(1);
      expect(mockApi.loadFromDefault).not.toHaveBeenCalled();
   });

   test('fora do cluster usa o ~/.kube/config', () => {
      loadService();

      expect(mockApi.loadFromDefault).toHaveBeenCalledTimes(1);
      expect(mockApi.loadFromCluster).not.toHaveBeenCalled();
   });
});


describe('getReplicas', () => {
   test('lê o Deployment do componente no namespace da Orbi e devolve as réplicas', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue({ spec: { replicas: 2 } });

      const result = await loadService().getReplicas('fleet');

      expect(mockApi.readNamespacedDeployment).toHaveBeenCalledWith({ name: 'fleet', namespace: 'orbi' });
      expect(result.value).toBe(2);
   });

   test('sem o campo replicas devolve 1 (o valor do Kubernetes)', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue({ spec: {} });

      expect((await loadService().getReplicas('fleet')).value).toBe(1);
   });

   test('um Deployment que não existe devolve null', async () => {
      mockApi.readNamespacedDeployment.mockRejectedValue(apiError(404));

      expect((await loadService().getReplicas('fleet')).value).toBeNull();
   });

   test('outro erro do cluster (ex: sem permissão) passa com o código', async () => {
      mockApi.readNamespacedDeployment.mockRejectedValue(apiError(403));

      await expect(loadService().getReplicas('fleet')).rejects.toMatchObject({ code: 403 });
   });

   test('sem ligação ao cluster lança um ClusterUnavailableError', async () => {
      mockApi.readNamespacedDeployment.mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

      await expect(loadService().getReplicas('fleet')).rejects.toMatchObject({ name: 'ClusterUnavailableError' });
   });
});


describe('getHpas', () => {
   // HPA como o cluster o devolve, com o alvo, os limites e a métrica do processador
   const hpa = (name, kind, target, fields = {}) => ({
      metadata: { name },
      spec: {
         scaleTargetRef: { kind, name: target },
         minReplicas: 1,
         maxReplicas: 3,
         metrics: [{ type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: 70 } } }],
         ...fields
      }
   });

   test('encontra o HPA que aponta para o Deployment, seja qual for o nome do HPA', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [hpa('orbi-gateway', 'Deployment', 'gateway')] });

      const result = await loadService().getHpas('gateway');

      expect(mockApi.listNamespacedHorizontalPodAutoscaler).toHaveBeenCalledWith({ namespace: 'orbi' });
      expect(result.value).toEqual([{ name: 'orbi-gateway', minReplicas: 1, maxReplicas: 3, cpuPercent: 70 }]);
   });

   test('um HPA de outro componente não conta', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [hpa('gateway', 'Deployment', 'gateway')] });

      expect((await loadService().getHpas('fleet')).value).toEqual([]);
   });

   test('um HPA que aponta para outro tipo de objeto com o mesmo nome não conta', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [hpa('fleet', 'StatefulSet', 'fleet')] });

      expect((await loadService().getHpas('fleet')).value).toEqual([]);
   });

   test('sem HPA no namespace devolve uma lista vazia', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [] });

      expect((await loadService().getHpas('fleet')).value).toEqual([]);
   });

   test('devolve todos os HPA que apontam para o mesmo Deployment', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({
         items: [hpa('fleet', 'Deployment', 'fleet'), hpa('fleet-2', 'Deployment', 'fleet')]
      });

      expect((await loadService().getHpas('fleet')).value.map(item => item.name)).toEqual(['fleet', 'fleet-2']);
   });

   test('sem o mínimo de réplicas, usa uma réplica (como o Kubernetes)', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [hpa('fleet', 'Deployment', 'fleet', { minReplicas: undefined })] });

      expect((await loadService().getHpas('fleet')).value[0].minReplicas).toBe(1);
   });

   test('um HPA sem a métrica do processador tem a percentagem a null (ex: só com a memória)', async () => {
      const memoryOnly = [{ type: 'Resource', resource: { name: 'memory', target: { type: 'Utilization', averageUtilization: 80 } } }];
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [hpa('fleet', 'Deployment', 'fleet', { metrics: memoryOnly })] });

      expect((await loadService().getHpas('fleet')).value[0].cpuPercent).toBeNull();
   });

   test('um HPA sem métricas tem a percentagem a null', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockResolvedValue({ items: [hpa('fleet', 'Deployment', 'fleet', { metrics: undefined })] });

      expect((await loadService().getHpas('fleet')).value[0].cpuPercent).toBeNull();
   });

   test('sem ligação ao cluster lança um ClusterUnavailableError', async () => {
      mockApi.listNamespacedHorizontalPodAutoscaler.mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

      await expect(loadService().getHpas('fleet')).rejects.toMatchObject({ name: 'ClusterUnavailableError' });
   });
});


describe('applyManifest', () => {
   const manifest = { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'fleet', namespace: 'orbi' }, spec: { replicas: 4 } };

   test('no dry-run envia o manifesto com o server-side apply, o gestor e o force, e dryRun All', async () => {
      mockApi.patch.mockResolvedValue({ spec: { replicas: 4 } });

      const result = await loadService().applyManifest(manifest, true);

      expect(mockApi.patch).toHaveBeenCalledWith(manifest, undefined, 'All', 'orbi-orchestrator', true, 'application/apply-patch+yaml');
      expect(result.value).toEqual({ spec: { replicas: 4 } });
   });

   test('ao aplicar a sério não envia o dryRun', async () => {
      mockApi.patch.mockResolvedValue({});

      await loadService().applyManifest(manifest, false);

      expect(mockApi.patch.mock.calls[0][2]).toBeUndefined();
   });

   test('um manifesto recusado pelo cluster passa com o código (ex: 422)', async () => {
      mockApi.patch.mockRejectedValue(apiError(422));

      await expect(loadService().applyManifest(manifest, true)).rejects.toMatchObject({ code: 422 });
   });
});


describe('deleteHpa', () => {
   test('no dry-run pede ao cluster para apagar o HPA do namespace da Orbi, com dryRun All', async () => {
      mockApi.deleteNamespacedHorizontalPodAutoscaler.mockResolvedValue({ status: 'Success' });

      const result = await loadService().deleteHpa('orbi-gateway', true);

      expect(mockApi.deleteNamespacedHorizontalPodAutoscaler).toHaveBeenCalledWith({ name: 'orbi-gateway', namespace: 'orbi', dryRun: 'All' });
      expect(result.value).toEqual({ status: 'Success' });
   });

   test('ao apagar a sério não envia o dryRun', async () => {
      mockApi.deleteNamespacedHorizontalPodAutoscaler.mockResolvedValue({});

      await loadService().deleteHpa('fleet', false);

      expect(mockApi.deleteNamespacedHorizontalPodAutoscaler).toHaveBeenCalledWith({ name: 'fleet', namespace: 'orbi', dryRun: undefined });
   });

   test.each([403, 404])('um erro do cluster passa com o código (%i)', async (code) => {
      mockApi.deleteNamespacedHorizontalPodAutoscaler.mockRejectedValue(apiError(code));

      await expect(loadService().deleteHpa('fleet', false)).rejects.toMatchObject({ code: code });
   });

   test('sem ligação ao cluster lança um ClusterUnavailableError', async () => {
      mockApi.deleteNamespacedHorizontalPodAutoscaler.mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

      await expect(loadService().deleteHpa('fleet', true)).rejects.toMatchObject({ name: 'ClusterUnavailableError' });
   });
});
