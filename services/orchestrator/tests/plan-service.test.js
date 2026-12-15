/**
 * Testes unitários dos passos que validam e aplicam uma ação (comuns ao '/plan' e ao '/apply').
 *
 * O cluster é substituído por um falso ('kubernetes-service').
 * As regras de segurança ('guardrails-util') e o manifesto ('manifest-util') são os verdadeiros.
 *
 * @updatedAt  15-12-2026
 */


jest.mock('../services/kubernetes-service', () => ({ getHpas: jest.fn(), getDeployment: jest.fn(), getLimitRange: jest.fn(), applyManifest: jest.fn(), deleteHpa: jest.fn() }));

const KubernetesService = require('../services/kubernetes-service');
const { checkPlan, applyPlan } = require('../services/plan-service');


const action = { action: 'scale', component: 'fleet', replicas: 3 };
const manifest = { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'fleet', namespace: 'orbi' }, spec: { replicas: 3 } };

// HPA como o 'getHpas' o devolve
const fleetHpa = { name: 'fleet', minReplicas: 2, maxReplicas: 4, cpuPercent: 60 };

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

/**
 * Criar uma ação HPA, com os valores que o administrador disse (os outros a null).
 *
 * @param   Object  fields  campos a mudar (ex: { maxReplicas: 4 })
 * @return  Object: a ação HPA
 */
function hpaAction(fields) {
   return { action: 'hpa', component: 'fleet', minReplicas: null, maxReplicas: null, cpuPercent: null, ...fields };
}


beforeEach(() => {
   KubernetesService.getHpas.mockResolvedValue({ value: [] });
   KubernetesService.getDeployment.mockResolvedValue({ value: { replicas: 1, containers: [{ name: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 }] } });
   KubernetesService.getLimitRange.mockResolvedValue({ value: null });
   KubernetesService.applyManifest.mockResolvedValue({ value: {} });
   KubernetesService.deleteHpa.mockResolvedValue({ value: {} });
});


describe('checkPlan: escalar', () => {
   test('uma ação permitida devolve a ação, o manifesto, o valor atual e o novo, depois do dry-run', async () => {
      const result = await checkPlan(action);

      expect(result.value).toEqual({ allowed: true, action: action, manifest: manifest, currentValue: 1, newValue: 3 });
      expect(KubernetesService.getHpas).toHaveBeenCalledWith('fleet');
      expect(KubernetesService.getDeployment).toHaveBeenCalledWith('fleet');
      expect(KubernetesService.applyManifest).toHaveBeenCalledWith(manifest, true, 'scale');
   });

   test('uma ação recusada pelas regras de segurança não faz o dry-run', async () => {
      const result = await checkPlan({ action: 'scale', component: 'fleet', replicas: 50 });

      expect(result.value).toEqual({ allowed: false, reason: 'O número de réplicas tem de estar entre 1 e 5.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('um componente com HPA não se escala à mão (e não faz o dry-run)', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });

      const result = await checkPlan(action);

      expect(result.value).toEqual({ allowed: false, reason: 'A Frota tem escalamento automático (HPA). Altere o HPA em vez das réplicas.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('recusa se o Deployment não existir no cluster', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: null });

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


describe('checkPlan: sem um dos três componentes', () => {
   test.each([
      ['um pedido que não é uma ação', { action: 'unsupported' }],
      ['um componente vazio', { action: 'scale', component: '', replicas: 3 }],
      ['um componente proibido', { action: 'scale', component: 'orchestrator', replicas: 2 }]
   ])('%s é recusado sem ler o cluster', async (name, refused) => {
      const result = await checkPlan(refused);

      expect(result.value.allowed).toBe(false);
      expect(KubernetesService.getHpas).not.toHaveBeenCalled();
      expect(KubernetesService.getDeployment).not.toHaveBeenCalled();
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });
});


describe('checkPlan: HPA', () => {
   test('sem HPA, cria um novo: o mínimo e o processador ficam com os valores de omissão', async () => {
      const result = await checkPlan(hpaAction({ maxReplicas: 4 }));

      expect(result.value.allowed).toBe(true);
      expect(result.value.action).toEqual({ action: 'hpa', component: 'fleet', minReplicas: 1, maxReplicas: 4, cpuPercent: 70 });
      expect(result.value.currentValue).toBeNull();
      expect(result.value.newValue).toEqual({ minReplicas: 1, maxReplicas: 4, cpuPercent: 70 });
      expect(result.value.manifest.metadata.name).toBe('fleet');
      expect(KubernetesService.applyManifest).toHaveBeenCalledWith(result.value.manifest, true, 'hpa');
   });

   test('sem HPA e sem o máximo, recusa (o máximo tem de ser dito)', async () => {
      const result = await checkPlan(hpaAction({ cpuPercent: 50 }));

      expect(result.value).toEqual({ allowed: false, reason: 'Diga o número máximo de réplicas.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('com HPA, os valores não ditos ficam como estão', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });

      const result = await checkPlan(hpaAction({ cpuPercent: 80 }));

      expect(result.value.action).toEqual({ action: 'hpa', component: 'fleet', minReplicas: 2, maxReplicas: 4, cpuPercent: 80 });
      expect(result.value.currentValue).toEqual({ minReplicas: 2, maxReplicas: 4, cpuPercent: 60 });
      expect(result.value.newValue).toEqual({ minReplicas: 2, maxReplicas: 4, cpuPercent: 80 });
   });

   test('com HPA, mantém o nome do HPA que já existe (ex: o do Helm Chart)', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [{ ...fleetHpa, name: 'orbi-fleet' }] });

      const result = await checkPlan(hpaAction({ maxReplicas: 5 }));

      expect(result.value.manifest.metadata.name).toBe('orbi-fleet');
      expect(result.value.manifest.spec.scaleTargetRef.name).toBe('fleet');
   });

   test('com um HPA sem a métrica do processador, o processador não dito fica com o de omissão', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [{ ...fleetHpa, cpuPercent: null }] });

      const result = await checkPlan(hpaAction({ maxReplicas: 3 }));

      expect(result.value.action.cpuPercent).toBe(70);
   });

   test('recusa se o mínimo do HPA atual ficar acima do máximo dito', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });

      const result = await checkPlan(hpaAction({ maxReplicas: 1 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O mínimo de réplicas não pode ser maior do que o máximo.' });
   });

   test('recusa com dois HPA para o mesmo Deployment (não se sabe qual alterar)', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa, { ...fleetHpa, name: 'fleet-2' }] });

      const result = await checkPlan(hpaAction({ maxReplicas: 3 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O componente \'fleet\' tem mais do que um HPA: não se sabe qual alterar.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('recusa se o Deployment não existir no cluster', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: null });

      const result = await checkPlan(hpaAction({ maxReplicas: 3 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O componente \'fleet\' não existe no cluster.' });
   });

   test('uma ação já completa (a do plano, no /apply) fica igual', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });
      const full = hpaAction({ minReplicas: 1, maxReplicas: 3, cpuPercent: 50 });

      const result = await checkPlan(full);

      expect(result.value.action).toEqual(full);
   });
});


describe('checkPlan: desativar o HPA', () => {
   const hpaOff = { action: 'hpaOff', component: 'gateway' };

   test('com HPA, devolve o HPA a apagar, o valor atual e null, depois do ensaio do apagar', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [{ name: 'orbi-gateway', minReplicas: 1, maxReplicas: 3, cpuPercent: 70 }] });

      const result = await checkPlan(hpaOff);

      expect(result.value).toEqual({
         allowed: true,
         action: hpaOff,
         manifest: { apiVersion: 'autoscaling/v2', kind: 'HorizontalPodAutoscaler', metadata: { name: 'orbi-gateway', namespace: 'orbi' } },
         currentValue: { minReplicas: 1, maxReplicas: 3, cpuPercent: 70 },
         newValue: null
      });
      expect(KubernetesService.deleteHpa).toHaveBeenCalledWith('orbi-gateway', true);
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('sem HPA, recusa sem ensaiar nada', async () => {
      const result = await checkPlan(hpaOff);

      expect(result.value).toEqual({ allowed: false, reason: 'A API Gateway não tem escalamento automático (HPA).' });
      expect(KubernetesService.deleteHpa).not.toHaveBeenCalled();
   });

   test('recusa se o cluster recusar o ensaio do apagar (ex: sem a permissão delete)', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });
      KubernetesService.deleteHpa.mockRejectedValue(apiError(403));

      const result = await checkPlan({ action: 'hpaOff', component: 'fleet' });

      expect(result.value).toEqual({ allowed: false, reason: 'O cluster recusou a alteração no ensaio (dry-run).' });
   });
});


describe('checkPlan: mudar recursos', () => {
   // recursos atuais do Deployment de teste (os do beforeEach): 100m, 500m, 128 MiB e 256 MiB
   const resources = (fields) => ({ action: 'resources', component: 'fleet', cpuRequest: null, cpuLimit: null, memoryRequest: null, memoryLimit: null, ...fields });

   test('os valores não ditos ficam com os atuais, e o plano mostra o antes e o depois', async () => {
      const result = await checkPlan(resources({ cpuLimit: 800 }));

      expect(result.value.allowed).toBe(true);
      expect(result.value.action).toEqual({ action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 800, memoryRequest: 128, memoryLimit: 256 });
      expect(result.value.currentValue).toEqual({ cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 });
      expect(result.value.newValue).toEqual({ cpuRequest: 100, cpuLimit: 800, memoryRequest: 128, memoryLimit: 256 });
   });

   test('o manifesto usa o nome do container do Deployment e é ensaiado com o server-side apply', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: { replicas: 1, containers: [{ name: 'orbi-fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 }] } });

      const result = await checkPlan(resources({ memoryLimit: 512 }));

      const container = result.value.manifest.spec.template.spec.containers[0];
      expect(container.name).toBe('orbi-fleet');
      expect(container.resources.limits).toEqual({ cpu: '500m', memory: '512Mi' });
      expect(KubernetesService.applyManifest).toHaveBeenCalledWith(result.value.manifest, true, 'resources');
   });

   test('recusa uma ação que não muda nenhum valor (nada dito)', async () => {
      const result = await checkPlan(resources({}));

      expect(result.value).toEqual({ allowed: false, reason: 'A ação não muda nenhum valor de processador ou de memória.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('recusa se o reservado completado ficar acima do máximo dito', async () => {
      const result = await checkPlan(resources({ cpuLimit: 50 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O processador reservado não pode ser maior do que o máximo.' });
   });

   test('recusa com mais do que um container (não se sabe qual alterar)', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: { replicas: 1, containers: [{ name: 'fleet' }, { name: 'sidecar' }] } });

      const result = await checkPlan(resources({ cpuLimit: 800 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O componente \'fleet\' tem mais do que um container: não se sabe qual alterar.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('mais do que um container não impede escalar', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: { replicas: 1, containers: [{ name: 'fleet' }, { name: 'sidecar' }] } });

      expect((await checkPlan(action)).value.allowed).toBe(true);
   });

   test('um Deployment sem recursos definidos obriga a dizer os valores', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: { replicas: 1, containers: [{ name: 'fleet', cpuRequest: null, cpuLimit: null, memoryRequest: null, memoryLimit: null }] } });

      const result = await checkPlan(resources({ cpuLimit: 500 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O processador tem de estar entre 10m e 1000m (milésimos de núcleo).' });
   });

   test('recusa se o Deployment não existir no cluster', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: null });

      const result = await checkPlan(resources({ cpuLimit: 800 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O componente \'fleet\' não existe no cluster.' });
   });
});


describe('checkPlan: LimitRange', () => {
   // os mínimos vêm do 'tests/setup.js' (2 núcleos e 4 GiB)
   const limitRange = (fields) => ({ action: 'limitRange', cpuLimit: null, memoryLimit: null, ...fields });

   test('sem LimitRange, os valores não ditos ficam com os mínimos, e o plano mostra o antes (null) e o depois', async () => {
      const result = await checkPlan(limitRange({ cpuLimit: 3000 }));

      expect(result.value).toEqual({
         allowed: true,
         action: { action: 'limitRange', cpuLimit: 3000, memoryLimit: 4096 },
         manifest: {
            apiVersion: 'v1',
            kind: 'LimitRange',
            metadata: { name: 'orbi-limits', namespace: 'orbi' },
            spec: { limits: [{ type: 'Container', max: { cpu: '3000m', memory: '4096Mi' } }] }
         },
         currentValue: null,
         newValue: { cpuLimit: 3000, memoryLimit: 4096 }
      });
      expect(KubernetesService.applyManifest).toHaveBeenCalledWith(result.value.manifest, true, 'limitRange');
   });

   test('sem nada dito e sem LimitRange, cria o LimitRange com os mínimos', async () => {
      const result = await checkPlan(limitRange({}));

      expect(result.value.action).toEqual({ action: 'limitRange', cpuLimit: 2000, memoryLimit: 4096 });
   });

   test('com um LimitRange, os valores não ditos ficam como estão', async () => {
      KubernetesService.getLimitRange.mockResolvedValue({ value: { cpuLimit: 3000, memoryLimit: 6144 } });

      const result = await checkPlan(limitRange({ memoryLimit: 8192 }));

      expect(result.value.action).toEqual({ action: 'limitRange', cpuLimit: 3000, memoryLimit: 8192 });
      expect(result.value.currentValue).toEqual({ cpuLimit: 3000, memoryLimit: 6144 });
   });

   test('não lê nenhum componente (o LimitRange vale para o namespace inteiro)', async () => {
      await checkPlan(limitRange({ cpuLimit: 3000 }));

      expect(KubernetesService.getHpas).not.toHaveBeenCalled();
      expect(KubernetesService.getDeployment).not.toHaveBeenCalled();
   });

   test('recusa um máximo abaixo do mínimo, sem fazer o dry-run', async () => {
      const result = await checkPlan(limitRange({ cpuLimit: 500 }));

      expect(result.value).toEqual({ allowed: false, reason: 'O processador máximo de cada container não pode ficar abaixo de 2000m (milésimos de núcleo).' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('recusa uma ação que não muda nada (nada dito, com um LimitRange)', async () => {
      KubernetesService.getLimitRange.mockResolvedValue({ value: { cpuLimit: 3000, memoryLimit: 6144 } });

      expect((await checkPlan(limitRange({}))).value).toEqual({ allowed: false, reason: 'A ação não muda nenhum valor do LimitRange.' });
   });

   test('um erro do cluster no dry-run (ex: sem permissão) recusa a ação', async () => {
      KubernetesService.applyManifest.mockRejectedValue(apiError(403));
      jest.spyOn(console, 'error').mockImplementation(() => {});

      expect((await checkPlan(limitRange({ cpuLimit: 3000 }))).value).toEqual({ allowed: false, reason: 'O cluster recusou a alteração no ensaio (dry-run).' });
   });
});


describe('checkPlan: componentes que não se podem alterar', () => {
   test('sem Deployment (ex: um MySQL, que é um StatefulSet), recusa pelo componente e não por não existir', async () => {
      KubernetesService.getDeployment.mockResolvedValue({ value: null });

      const result = await checkPlan({ action: 'scale', component: 'mysql-fleet', replicas: 2 });

      expect(result.value).toEqual({ allowed: false, reason: 'Só se podem alterar a API Gateway, a Autenticação e a Frota.' });
   });
});


describe('checkPlan: ações inválidas', () => {
   test.each([null, undefined, 'scale'])('uma ação que não é um objeto é recusada (%p)', async (invalid) => {
      const result = await checkPlan(invalid);

      expect(result.value).toEqual({ allowed: false, reason: 'A ação não é permitida.' });
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });
});


describe('applyPlan', () => {
   test('faz o dry-run e depois aplica a sério', async () => {
      const result = await applyPlan(action);

      expect(result.value.allowed).toBe(true);
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(1, manifest, true, 'scale');
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(2, manifest, false, 'scale');
   });

   test('aplica o HPA completo', async () => {
      const result = await applyPlan(hpaAction({ maxReplicas: 4 }));

      expect(result.value.allowed).toBe(true);
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(2, result.value.manifest, false, 'hpa');
      expect(result.value.manifest.spec).toMatchObject({ minReplicas: 1, maxReplicas: 4 });
   });

   test('desativar o HPA: ensaia e depois apaga o HPA pelo nome, sem aplicar manifestos', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });

      const result = await applyPlan({ action: 'hpaOff', component: 'fleet' });

      expect(result.value.allowed).toBe(true);
      expect(KubernetesService.deleteHpa).toHaveBeenNthCalledWith(1, 'fleet', true);
      expect(KubernetesService.deleteHpa).toHaveBeenNthCalledWith(2, 'fleet', false);
      expect(KubernetesService.applyManifest).not.toHaveBeenCalled();
   });

   test('aplica os recursos completos', async () => {
      const result = await applyPlan({ action: 'resources', component: 'fleet', cpuRequest: null, cpuLimit: 800, memoryRequest: null, memoryLimit: null });

      expect(result.value.allowed).toBe(true);
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(2, result.value.manifest, false, 'resources');
   });

   test('aplica o LimitRange completo', async () => {
      const result = await applyPlan({ action: 'limitRange', cpuLimit: 3000, memoryLimit: null });

      expect(result.value.allowed).toBe(true);
      expect(KubernetesService.applyManifest).toHaveBeenNthCalledWith(2, result.value.manifest, false, 'limitRange');
      expect(result.value.manifest.spec.limits[0].max).toEqual({ cpu: '3000m', memory: '4096Mi' });
   });

   test('desativar o HPA: um erro do cluster ao apagar a sério passa (ex: o HPA já foi apagado)', async () => {
      KubernetesService.getHpas.mockResolvedValue({ value: [fleetHpa] });
      KubernetesService.deleteHpa
         .mockResolvedValueOnce({ value: {} })
         .mockRejectedValueOnce(apiError(404));

      await expect(applyPlan({ action: 'hpaOff', component: 'fleet' })).rejects.toMatchObject({ code: 404 });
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
