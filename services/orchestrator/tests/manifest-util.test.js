/**
 * Testes unitários da construção dos manifestos Kubernetes das ações.
 *
 * O namespace vem do 'tests/setup.js' (KUBERNETES_NAMESPACE=orbi).
 *
 * @updatedAt  07-12-2026
 */


const { buildManifest } = require('../utils/manifest-util');


// o que o 'plan-service' leria do cluster: um componente sem escalamento automático
const noHpa = { hpa: null };


describe('buildManifest: escalar', () => {
   test('constrói a alteração às réplicas do Deployment do componente', () => {
      expect(buildManifest({ action: 'scale', component: 'fleet', replicas: 4 }, noHpa)).toEqual({
         apiVersion: 'apps/v1',
         kind: 'Deployment',
         metadata: { name: 'fleet', namespace: 'orbi' },
         spec: { replicas: 4 }
      });
   });

   test.each(['gateway', 'auth', 'fleet'])('o Deployment tem o nome do componente (%s)', (component) => {
      expect(buildManifest({ action: 'scale', component: component, replicas: 2 }, noHpa).metadata.name).toBe(component);
   });
});


describe('buildManifest: HPA', () => {
   const action = { action: 'hpa', component: 'fleet', minReplicas: 2, maxReplicas: 4, cpuPercent: 60 };

   test('constrói o HPA completo do Deployment do componente', () => {
      expect(buildManifest(action, noHpa)).toEqual({
         apiVersion: 'autoscaling/v2',
         kind: 'HorizontalPodAutoscaler',
         metadata: { name: 'fleet', namespace: 'orbi' },
         spec: {
            scaleTargetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: 'fleet' },
            minReplicas: 2,
            maxReplicas: 4,
            metrics: [{
               type: 'Resource',
               resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: 60 } }
            }]
         }
      });
   });

   test.each(['gateway', 'auth', 'fleet'])('um HPA novo fica com o nome do componente (%s)', (component) => {
      expect(buildManifest({ ...action, component: component }, noHpa).metadata.name).toBe(component);
   });

   test('um HPA que já existe mantém o nome (ex: o do Helm Chart)', () => {
      const manifest = buildManifest({ ...action, component: 'gateway' }, { hpa: { name: 'orbi-gateway' } });

      expect(manifest.metadata.name).toBe('orbi-gateway');
      expect(manifest.spec.scaleTargetRef.name).toBe('gateway');
   });
});


describe('buildManifest: desativar o HPA', () => {
   test('só identifica o HPA a apagar, sem o spec', () => {
      expect(buildManifest({ action: 'hpaOff', component: 'fleet' }, { hpa: { name: 'fleet' } })).toEqual({
         apiVersion: 'autoscaling/v2',
         kind: 'HorizontalPodAutoscaler',
         metadata: { name: 'fleet', namespace: 'orbi' }
      });
   });

   test('usa o nome do HPA que existe (ex: o do Helm Chart), e não o do componente', () => {
      expect(buildManifest({ action: 'hpaOff', component: 'gateway' }, { hpa: { name: 'orbi-gateway' } }).metadata.name).toBe('orbi-gateway');
   });
});


describe('buildManifest: mudar recursos', () => {
   const action = { action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 };
   const cluster = { hpa: null, resources: { container: 'fleet', cpuRequest: 50, cpuLimit: 200, memoryRequest: 64, memoryLimit: 128 } };

   test('constrói os recursos do container do Deployment, no formato do Kubernetes', () => {
      expect(buildManifest(action, cluster)).toEqual({
         apiVersion: 'apps/v1',
         kind: 'Deployment',
         metadata: { name: 'fleet', namespace: 'orbi' },
         spec: {
            template: {
               spec: {
                  containers: [{
                     name: 'fleet',
                     resources: {
                        requests: { cpu: '100m', memory: '128Mi' },
                        limits: { cpu: '500m', memory: '256Mi' }
                     }
                  }]
               }
            }
         }
      });
   });

   test('o container tem o nome do que já existe no Deployment (ex: o do Helm Chart)', () => {
      const manifest = buildManifest({ ...action, component: 'gateway' }, { hpa: null, resources: { ...cluster.resources, container: 'orbi-gateway' } });

      expect(manifest.metadata.name).toBe('gateway');
      expect(manifest.spec.template.spec.containers[0].name).toBe('orbi-gateway');
   });

   test('só tem os recursos (não mexe na imagem, nas portas nem nas variáveis)', () => {
      expect(Object.keys(buildManifest(action, cluster).spec.template.spec.containers[0])).toEqual(['name', 'resources']);
   });
});


describe('buildManifest: LimitRange', () => {
   test('constrói o LimitRange com os máximos de cada container, no formato do Kubernetes', () => {
      expect(buildManifest({ action: 'limitRange', cpuLimit: 2000, memoryLimit: 4096 }, { limitRange: null })).toEqual({
         apiVersion: 'v1',
         kind: 'LimitRange',
         metadata: { name: 'orbi-limits', namespace: 'orbi' },
         spec: {
            limits: [{
               type: 'Container',
               max: { cpu: '2000m', memory: '4096Mi' }
            }]
         }
      });
   });

   test('tem sempre o mesmo nome, mesmo que já exista um LimitRange', () => {
      const manifest = buildManifest({ action: 'limitRange', cpuLimit: 3000, memoryLimit: 6144 }, { limitRange: { cpuLimit: 2000, memoryLimit: 4096 } });

      expect(manifest.metadata.name).toBe('orbi-limits');
   });
});


describe('buildManifest: ações desconhecidas', () => {
   test('lança um erro (as regras de segurança já as deviam ter recusado)', () => {
      expect(() => buildManifest({ action: 'delete', component: 'fleet' }, noHpa)).toThrow('Não há manifesto para a ação \'delete\'.');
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

         expect(build({ action: 'scale', component: 'auth', replicas: 2 }, noHpa).metadata.namespace).toBe('outro');
      });
   });
});
