/**
 * Testes unitários das regras de segurança (guardrails) das ações.
 *
 * O máximo de réplicas vem do 'tests/setup.js' (MAX_REPLICAS=5), e os mínimos do LimitRange também
 * (LIMIT_RANGE_MIN_CPU=2 e LIMIT_RANGE_MIN_MEMORY=4Gi).
 *
 * @updatedAt  07-12-2026
 */


const { checkAction } = require('../utils/guardrails-util');


// o que o 'plan-service' leria do cluster: um componente sem escalamento automático
const noHpa = { hpa: null };


describe('checkAction: escalar', () => {
   test.each(['gateway', 'auth', 'fleet'])('permite escalar o componente %s', (component) => {
      expect(checkAction({ action: 'scale', component: component, replicas: 3 }, noHpa)).toEqual({ allowed: true });
   });

   test.each([1, 5])('permite %i réplicas (limite)', (replicas) => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: replicas }, noHpa).allowed).toBe(true);
   });

   test.each([0, 6, -1, 50])('recusa %i réplicas', (replicas) => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: replicas }, noHpa)).toEqual({
         allowed: false,
         reason: 'O número de réplicas tem de estar entre 1 e 5.'
      });
   });

   test.each([2.5, '3', null, undefined])('recusa réplicas que não são um número inteiro (%p)', (replicas) => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: replicas }, noHpa).allowed).toBe(false);
   });

   test.each(['orchestrator', 'mysql-auth', 'mysql-fleet', 'ollama', 'frota', '', undefined])('recusa o componente %p', (component) => {
      expect(checkAction({ action: 'scale', component: component, replicas: 2 }, noHpa)).toEqual({
         allowed: false,
         reason: 'Só se podem alterar a API Gateway, a Autenticação e a Frota.'
      });
   });

   test('recusa uma ação com campos a mais (ex: outro namespace)', () => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: 2, namespace: 'kube-system' }, noHpa)).toEqual({
         allowed: false,
         reason: 'A ação tem campos inesperados.'
      });
   });

   test.each([
      ['gateway', 'A API Gateway'],
      ['auth', 'A Autenticação'],
      ['fleet', 'A Frota']
   ])('recusa escalar à mão o componente %s com HPA', (component, name) => {
      expect(checkAction({ action: 'scale', component: component, replicas: 2 }, { hpa: { name: component } })).toEqual({
         allowed: false,
         reason: `${name} tem escalamento automático (HPA). Altere o HPA em vez das réplicas.`
      });
   });
});


describe('checkAction: HPA', () => {
   // ação HPA válida, a que cada teste muda um campo
   const hpa = (fields) => ({ action: 'hpa', component: 'fleet', minReplicas: 1, maxReplicas: 3, cpuPercent: 70, ...fields });

   test.each(['gateway', 'auth', 'fleet'])('permite o HPA do componente %s', (component) => {
      expect(checkAction(hpa({ component: component }), noHpa)).toEqual({ allowed: true });
   });

   test('permite os limites (mínimo 1, máximo 5, processador a 10% e 90%)', () => {
      expect(checkAction(hpa({ minReplicas: 1, maxReplicas: 5, cpuPercent: 10 }), noHpa).allowed).toBe(true);
      expect(checkAction(hpa({ minReplicas: 1, maxReplicas: 5, cpuPercent: 90 }), noHpa).allowed).toBe(true);
   });

   test('permite o mínimo igual ao máximo (réplicas fixas)', () => {
      expect(checkAction(hpa({ minReplicas: 2, maxReplicas: 2 }), noHpa).allowed).toBe(true);
   });

   test.each([0, 6, 2.5, '1', null])('recusa o mínimo %p', (value) => {
      expect(checkAction(hpa({ minReplicas: value }), noHpa)).toEqual({
         allowed: false,
         reason: 'O mínimo de réplicas tem de estar entre 1 e 5.'
      });
   });

   test('recusa sem o máximo (sem HPA, tem de ser dito)', () => {
      expect(checkAction(hpa({ maxReplicas: null }), noHpa)).toEqual({
         allowed: false,
         reason: 'Diga o número máximo de réplicas.'
      });
   });

   test.each([0, 6, 2.5, '3'])('recusa o máximo %p', (value) => {
      expect(checkAction(hpa({ maxReplicas: value }), noHpa)).toEqual({
         allowed: false,
         reason: 'O máximo de réplicas tem de estar entre 1 e 5.'
      });
   });

   test.each([9, 91, 0, 70.5, '70', null])('recusa o processador a %p', (value) => {
      expect(checkAction(hpa({ cpuPercent: value }), noHpa)).toEqual({
         allowed: false,
         reason: 'A percentagem de processador tem de estar entre 10% e 90%.'
      });
   });

   test('recusa o mínimo maior do que o máximo', () => {
      expect(checkAction(hpa({ minReplicas: 3, maxReplicas: 2 }), noHpa)).toEqual({
         allowed: false,
         reason: 'O mínimo de réplicas não pode ser maior do que o máximo.'
      });
   });

   test.each(['orchestrator', 'mysql-fleet', 'ollama'])('recusa o HPA do componente %p', (component) => {
      expect(checkAction(hpa({ component: component }), noHpa).reason).toBe('Só se podem alterar a API Gateway, a Autenticação e a Frota.');
   });

   test('recusa o campo das réplicas do escalar (campo a mais)', () => {
      expect(checkAction(hpa({ replicas: 2 }), noHpa).reason).toBe('A ação tem campos inesperados.');
   });

   test('o HPA de um componente que já tem HPA é permitido (é alterá-lo)', () => {
      expect(checkAction(hpa({}), { hpa: { name: 'fleet' } }).allowed).toBe(true);
   });
});


describe('checkAction: desativar o HPA', () => {
   test.each(['gateway', 'auth', 'fleet'])('permite desativar o HPA do componente %s', (component) => {
      expect(checkAction({ action: 'hpaOff', component: component }, { hpa: { name: component } })).toEqual({ allowed: true });
   });

   test.each([
      ['gateway', 'A API Gateway'],
      ['auth', 'A Autenticação'],
      ['fleet', 'A Frota']
   ])('recusa desativar o HPA do componente %s se não tiver HPA', (component, name) => {
      expect(checkAction({ action: 'hpaOff', component: component }, noHpa)).toEqual({
         allowed: false,
         reason: `${name} não tem escalamento automático (HPA).`
      });
   });

   test.each(['orchestrator', 'mysql-fleet', 'ollama'])('recusa desativar o HPA do componente %p', (component) => {
      expect(checkAction({ action: 'hpaOff', component: component }, { hpa: { name: component } }).reason)
         .toBe('Só se podem alterar a API Gateway, a Autenticação e a Frota.');
   });

   test('recusa campos a mais (ex: os valores do HPA)', () => {
      expect(checkAction({ action: 'hpaOff', component: 'fleet', maxReplicas: 3 }, { hpa: { name: 'fleet' } }).reason)
         .toBe('A ação tem campos inesperados.');
   });

   test('recusa o nome com hífen (o nome da ação é hpaOff)', () => {
      expect(checkAction({ action: 'hpa-off', component: 'fleet' }, { hpa: { name: 'fleet' } }).reason).toBe('A ação não é permitida.');
   });
});


describe('checkAction: mudar recursos', () => {
   // recursos atuais do Deployment (como o 'plan-service' os leria) e ação que muda o processador máximo
   const current = { cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 };
   const cluster = { hpa: null, resources: current };
   const resources = (fields) => ({ action: 'resources', component: 'fleet', ...current, cpuLimit: 800, ...fields });

   test.each(['gateway', 'auth', 'fleet'])('permite mudar os recursos do componente %s', (component) => {
      expect(checkAction(resources({ component: component }), cluster)).toEqual({ allowed: true });
   });

   test('permite os limites (10m e 1000m de processador, 64 MiB e 1024 MiB de memória)', () => {
      expect(checkAction(resources({ cpuRequest: 10, cpuLimit: 1000, memoryRequest: 64, memoryLimit: 1024 }), cluster).allowed).toBe(true);
   });

   test('permite o reservado igual ao máximo', () => {
      expect(checkAction(resources({ cpuRequest: 500, cpuLimit: 500, memoryRequest: 256, memoryLimit: 256 }), cluster).allowed).toBe(true);
   });

   test('um componente com HPA pode mudar os recursos', () => {
      expect(checkAction(resources({}), { hpa: { name: 'fleet' }, resources: current }).allowed).toBe(true);
   });

   test.each([
      ['cpuRequest', 9], ['cpuRequest', 1001], ['cpuLimit', 0], ['cpuLimit', 2000], ['cpuLimit', 250.5], ['cpuLimit', '500m'], ['cpuRequest', null]
   ])('recusa o processador fora dos limites (%s = %p)', (field, value) => {
      expect(checkAction(resources({ [field]: value }), cluster)).toEqual({
         allowed: false,
         reason: 'O processador tem de estar entre 10m e 1000m (milésimos de núcleo).'
      });
   });

   test.each([
      ['memoryRequest', 63], ['memoryRequest', 1025], ['memoryLimit', 0], ['memoryLimit', 2048], ['memoryLimit', 128.5], ['memoryLimit', '256Mi'], ['memoryLimit', null]
   ])('recusa a memória fora dos limites (%s = %p)', (field, value) => {
      expect(checkAction(resources({ [field]: value }), cluster)).toEqual({
         allowed: false,
         reason: 'A memória tem de estar entre 64 MiB e 1024 MiB.'
      });
   });

   test('recusa o processador reservado acima do máximo', () => {
      expect(checkAction(resources({ cpuRequest: 600, cpuLimit: 500 }), cluster).reason).toBe('O processador reservado não pode ser maior do que o máximo.');
   });

   test('recusa a memória reservada acima da máxima', () => {
      expect(checkAction(resources({ memoryRequest: 512, memoryLimit: 256 }), cluster).reason).toBe('A memória reservada não pode ser maior do que a máxima.');
   });

   test('recusa uma ação que não muda nenhum valor (nada dito, ou os mesmos valores)', () => {
      expect(checkAction({ action: 'resources', component: 'fleet', ...current }, cluster)).toEqual({
         allowed: false,
         reason: 'A ação não muda nenhum valor de processador ou de memória.'
      });
   });

   test('recusa os componentes que não se podem alterar', () => {
      expect(checkAction(resources({ component: 'ollama' }), cluster).reason).toBe('Só se podem alterar a API Gateway, a Autenticação e a Frota.');
   });

   test('recusa campos a mais (ex: as réplicas)', () => {
      expect(checkAction(resources({ replicas: 2 }), cluster).reason).toBe('A ação tem campos inesperados.');
   });
});


describe('checkAction: LimitRange', () => {
   // sem LimitRange no cluster, e com um LimitRange com os mínimos
   const noLimitRange = { limitRange: null };
   const minLimitRange = { limitRange: { cpuLimit: 2000, memoryLimit: 4096 } };
   const limitRange = (fields) => ({ action: 'limitRange', cpuLimit: 3000, memoryLimit: 6144, ...fields });

   test('permite criar um LimitRange', () => {
      expect(checkAction(limitRange({}), noLimitRange)).toEqual({ allowed: true });
   });

   test('permite os mínimos (2000m de processador e 4096 MiB de memória)', () => {
      expect(checkAction(limitRange({ cpuLimit: 2000, memoryLimit: 4096 }), noLimitRange).allowed).toBe(true);
   });

   test('permite alterar um LimitRange que já existe', () => {
      expect(checkAction(limitRange({}), minLimitRange).allowed).toBe(true);
   });

   test.each([1999, 0, 2500.5, '3000m', null])('recusa o processador abaixo do mínimo ou inválido (%p)', (value) => {
      expect(checkAction(limitRange({ cpuLimit: value }), noLimitRange)).toEqual({
         allowed: false,
         reason: 'O processador máximo de cada container não pode ficar abaixo de 2000m (milésimos de núcleo).'
      });
   });

   test.each([4095, 1024, 5000.5, '6Gi', null])('recusa a memória abaixo do mínimo ou inválida (%p)', (value) => {
      expect(checkAction(limitRange({ memoryLimit: value }), noLimitRange)).toEqual({
         allowed: false,
         reason: 'A memória máxima de cada container não pode ficar abaixo de 4096 MiB.'
      });
   });

   test('recusa os mesmos valores do LimitRange atual', () => {
      expect(checkAction(limitRange({ cpuLimit: 2000, memoryLimit: 4096 }), minLimitRange)).toEqual({
         allowed: false,
         reason: 'A ação não muda nenhum valor do LimitRange.'
      });
   });

   test('recusa um componente (o LimitRange vale para o namespace inteiro)', () => {
      expect(checkAction(limitRange({ component: 'fleet' }), noLimitRange).reason).toBe('A ação tem campos inesperados.');
   });

   test('recusa campos de outras ações (ex: o processador reservado)', () => {
      expect(checkAction(limitRange({ cpuRequest: 100 }), noLimitRange).reason).toBe('A ação tem campos inesperados.');
   });
});


describe('checkAction: ações não permitidas', () => {
   test('recusa um pedido que o modelo não reconheceu como uma ação', () => {
      expect(checkAction({ action: 'unsupported', component: '', replicas: 0 }, noHpa)).toEqual({
         allowed: false,
         reason: 'O pedido não corresponde a nenhuma ação permitida.'
      });
   });

   test.each(['delete', 'apagar', 'toString', '__proto__', '', undefined])('recusa a ação %p', (action) => {
      expect(checkAction({ action: action, component: 'fleet', replicas: 2 }, noHpa)).toEqual({
         allowed: false,
         reason: 'A ação não é permitida.'
      });
   });

   test.each([null, undefined, 'scale', 42, []])('recusa uma ação que não é um objeto (%p)', (action) => {
      expect(checkAction(action, noHpa)).toEqual({ allowed: false, reason: 'A ação não é permitida.' });
   });
});


describe('configuração', () => {
   const original = {
      MAX_REPLICAS: process.env.MAX_REPLICAS,
      MAX_CPU: process.env.MAX_CPU,
      MAX_MEMORY: process.env.MAX_MEMORY,
      LIMIT_RANGE_MIN_CPU: process.env.LIMIT_RANGE_MIN_CPU,
      LIMIT_RANGE_MIN_MEMORY: process.env.LIMIT_RANGE_MIN_MEMORY
   };

   afterEach(() => {
      Object.assign(process.env, original);
   });

   test.each([undefined, '', '0', 'abc', '2.5'])('não arranca sem um MAX_REPLICAS válido (%p)', (value) => {
      if (value === undefined)
         delete process.env.MAX_REPLICAS;
      else
         process.env.MAX_REPLICAS = value;

      expect(() => jest.isolateModules(() => require('../utils/guardrails-util'))).toThrow('MAX_REPLICAS');
   });

   test('o máximo de réplicas vem da configuração', () => {
      process.env.MAX_REPLICAS = '3';

      jest.isolateModules(() => {
         const { checkAction: check } = require('../utils/guardrails-util');

         expect(check({ action: 'scale', component: 'fleet', replicas: 3 }, noHpa).allowed).toBe(true);
         expect(check({ action: 'scale', component: 'fleet', replicas: 4 }, noHpa).reason).toBe('O número de réplicas tem de estar entre 1 e 3.');
      });
   });

   test.each([undefined, '', 'abc', '5m', '-1'])('não arranca sem um MAX_CPU válido (%p)', (value) => {
      if (value === undefined)
         delete process.env.MAX_CPU;
      else
         process.env.MAX_CPU = value;

      expect(() => jest.isolateModules(() => require('../utils/guardrails-util'))).toThrow('MAX_CPU');
   });

   test.each([undefined, '', 'abc', '32Mi', '1GB'])('não arranca sem um MAX_MEMORY válido (%p)', (value) => {
      if (value === undefined)
         delete process.env.MAX_MEMORY;
      else
         process.env.MAX_MEMORY = value;

      expect(() => jest.isolateModules(() => require('../utils/guardrails-util'))).toThrow('MAX_MEMORY');
   });

   test('os máximos dos recursos vêm da configuração, no formato do Kubernetes', () => {
      process.env.MAX_CPU = '500m';
      process.env.MAX_MEMORY = '0.5Gi';

      jest.isolateModules(() => {
         const { checkAction: check } = require('../utils/guardrails-util');
         const cluster = { hpa: null, resources: { cpuRequest: 100, cpuLimit: 200, memoryRequest: 128, memoryLimit: 256 } };
         const action = { action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 600, memoryRequest: 128, memoryLimit: 256 };

         expect(check(action, cluster).reason).toBe('O processador tem de estar entre 10m e 500m (milésimos de núcleo).');
         expect(check({ ...action, cpuLimit: 500, memoryLimit: 600 }, cluster).reason).toBe('A memória tem de estar entre 64 MiB e 512 MiB.');
      });
   });

   test.each([undefined, '', 'abc', '2 núcleos', '500m'])('não arranca sem um LIMIT_RANGE_MIN_CPU válido e não abaixo do MAX_CPU (%p)', (value) => {
      if (value === undefined)
         delete process.env.LIMIT_RANGE_MIN_CPU;
      else
         process.env.LIMIT_RANGE_MIN_CPU = value;

      expect(() => jest.isolateModules(() => require('../utils/guardrails-util'))).toThrow('LIMIT_RANGE_MIN_CPU');
   });

   test.each([undefined, '', 'abc', '4GB', '512Mi'])('não arranca sem um LIMIT_RANGE_MIN_MEMORY válido e não abaixo do MAX_MEMORY (%p)', (value) => {
      if (value === undefined)
         delete process.env.LIMIT_RANGE_MIN_MEMORY;
      else
         process.env.LIMIT_RANGE_MIN_MEMORY = value;

      expect(() => jest.isolateModules(() => require('../utils/guardrails-util'))).toThrow('LIMIT_RANGE_MIN_MEMORY');
   });

   test('os mínimos do LimitRange podem ser iguais aos máximos de um componente', () => {
      process.env.LIMIT_RANGE_MIN_CPU = '1';
      process.env.LIMIT_RANGE_MIN_MEMORY = '1Gi';

      jest.isolateModules(() => {
         const { checkAction: check } = require('../utils/guardrails-util');

         expect(check({ action: 'limitRange', cpuLimit: 1000, memoryLimit: 1024 }, { limitRange: null }).allowed).toBe(true);
         expect(check({ action: 'limitRange', cpuLimit: 999, memoryLimit: 1024 }, { limitRange: null }).reason)
            .toBe('O processador máximo de cada container não pode ficar abaixo de 1000m (milésimos de núcleo).');
      });
   });
});
