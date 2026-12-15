/**
 * Testes unitários dos pedidos ao cluster (cliente oficial do Kubernetes).
 *
 * O cliente é substituído por um falso: não há cluster.
 * O namespace vem do 'tests/setup.js' (KUBERNETES_NAMESPACE=orbi).
 *
 * @updatedAt  07-12-2026
 */


// funções falsas do cliente, partilhadas pelos testes
const mockApi = {
   readNamespacedDeployment: jest.fn(),
   readNamespacedLimitRange: jest.fn(),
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
   CoreV1Api: class {},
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


describe('getDeployment', () => {
   // Deployment como o cluster o devolve, com um container e os seus recursos
   const deployment = (fields = {}, resources = { requests: { cpu: '100m', memory: '128Mi' }, limits: { cpu: '0.5', memory: '1Gi' } }) => ({
      spec: { replicas: 2, template: { spec: { containers: [{ name: 'fleet', image: 'nginx', resources }] } }, ...fields }
   });

   test('lê o Deployment no namespace da Orbi e devolve as réplicas e os recursos, em milésimos de núcleo e MiB', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue(deployment());

      const result = await loadService().getDeployment('fleet');

      expect(mockApi.readNamespacedDeployment).toHaveBeenCalledWith({ name: 'fleet', namespace: 'orbi' });
      expect(result.value).toEqual({
         replicas: 2,
         containers: [{ name: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 1024 }]
      });
   });

   test('sem o campo replicas devolve 1 (o valor do Kubernetes)', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue(deployment({ replicas: undefined }));

      expect((await loadService().getDeployment('fleet')).value.replicas).toBe(1);
   });

   test('um valor que não está definido vem a null (ex: sem limits)', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue(deployment({}, { requests: { cpu: '100m' } }));

      expect((await loadService().getDeployment('fleet')).value.containers[0]).toEqual({
         name: 'fleet', cpuRequest: 100, cpuLimit: null, memoryRequest: null, memoryLimit: null
      });
   });

   test('um container sem recursos tem os quatro valores a null', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue(deployment({}, null));

      expect((await loadService().getDeployment('fleet')).value.containers[0]).toEqual({
         name: 'fleet', cpuRequest: null, cpuLimit: null, memoryRequest: null, memoryLimit: null
      });
   });

   test('uma memória que não é um número inteiro de MiB vem a null (ex: 500M)', async () => {
      mockApi.readNamespacedDeployment.mockResolvedValue(deployment({}, { limits: { memory: '500M' }, requests: { memory: '0.5Gi' } }));

      const container = (await loadService().getDeployment('fleet')).value.containers[0];

      expect(container.memoryLimit).toBeNull();
      expect(container.memoryRequest).toBe(512);
   });

   test('devolve todos os containers (o plan-service recusa quando há mais de um)', async () => {
      const spec = { template: { spec: { containers: [{ name: 'fleet' }, { name: 'sidecar' }] } } };
      mockApi.readNamespacedDeployment.mockResolvedValue({ spec });

      expect((await loadService().getDeployment('fleet')).value.containers.map(container => container.name)).toEqual(['fleet', 'sidecar']);
   });

   test('um Deployment que não existe devolve null', async () => {
      mockApi.readNamespacedDeployment.mockRejectedValue(apiError(404));

      expect((await loadService().getDeployment('fleet')).value).toBeNull();
   });

   test('outro erro do cluster (ex: sem permissão) passa com o código', async () => {
      mockApi.readNamespacedDeployment.mockRejectedValue(apiError(403));

      await expect(loadService().getDeployment('fleet')).rejects.toMatchObject({ code: 403 });
   });

   test('sem ligação ao cluster lança um ClusterUnavailableError', async () => {
      mockApi.readNamespacedDeployment.mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

      await expect(loadService().getDeployment('fleet')).rejects.toMatchObject({ name: 'ClusterUnavailableError' });
   });
});


describe('getLimitRange', () => {
   // LimitRange como o cluster o devolve (o Kubernetes acrescenta o 'default' e o 'defaultRequest' iguais ao máximo)
   const limitRange = (max) => ({ spec: { limits: [{ type: 'Container', max: max, default: max, defaultRequest: max }] } });

   test('lê o LimitRange do Orquestrador no namespace da Orbi e devolve os máximos, em milésimos de núcleo e MiB', async () => {
      mockApi.readNamespacedLimitRange.mockResolvedValue(limitRange({ cpu: '2', memory: '4Gi' }));

      const result = await loadService().getLimitRange();

      expect(mockApi.readNamespacedLimitRange).toHaveBeenCalledWith({ name: 'orbi-limits', namespace: 'orbi' });
      expect(result.value).toEqual({ cpuLimit: 2000, memoryLimit: 4096 });
   });

   test('só lê os máximos de cada container (ignora os de outros tipos, ex: Pod)', async () => {
      mockApi.readNamespacedLimitRange.mockResolvedValue({
         spec: { limits: [{ type: 'Pod', max: { cpu: '8', memory: '16Gi' } }, { type: 'Container', max: { cpu: '3000m', memory: '6Gi' } }] }
      });

      expect((await loadService().getLimitRange()).value).toEqual({ cpuLimit: 3000, memoryLimit: 6144 });
   });

   test('um máximo que não está definido vem a null', async () => {
      mockApi.readNamespacedLimitRange.mockResolvedValue(limitRange({ cpu: '2' }));

      expect((await loadService().getLimitRange()).value).toEqual({ cpuLimit: 2000, memoryLimit: null });
   });

   test('um LimitRange que não existe devolve null', async () => {
      mockApi.readNamespacedLimitRange.mockRejectedValue(apiError(404));

      expect((await loadService().getLimitRange()).value).toBeNull();
   });

   test('outro erro do cluster (ex: sem permissão) passa com o código', async () => {
      mockApi.readNamespacedLimitRange.mockRejectedValue(apiError(403));

      await expect(loadService().getLimitRange()).rejects.toMatchObject({ code: 403 });
   });

   test('sem ligação ao cluster lança um ClusterUnavailableError', async () => {
      mockApi.readNamespacedLimitRange.mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

      await expect(loadService().getLimitRange()).rejects.toMatchObject({ name: 'ClusterUnavailableError' });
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

   test('no dry-run envia o manifesto com o server-side apply, o gestor da ação e o force, e dryRun All', async () => {
      mockApi.patch.mockResolvedValue({ spec: { replicas: 4 } });

      const result = await loadService().applyManifest(manifest, true, 'scale');

      expect(mockApi.patch).toHaveBeenCalledWith(manifest, undefined, 'All', 'orbi-orchestrator-scale', true, 'application/apply-patch+yaml');
      expect(result.value).toEqual({ spec: { replicas: 4 } });
   });

   test('ao aplicar a sério não envia o dryRun', async () => {
      mockApi.patch.mockResolvedValue({});

      await loadService().applyManifest(manifest, false, 'scale');

      expect(mockApi.patch.mock.calls[0][2]).toBeUndefined();
   });

   test.each(['scale', 'hpa', 'resources'])('cada ação tem o seu gestor (%s), para não apagar os campos das outras', async (action) => {
      mockApi.patch.mockResolvedValue({});

      await loadService().applyManifest(manifest, true, action);

      expect(mockApi.patch.mock.calls[0][3]).toBe(`orbi-orchestrator-${action}`);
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
