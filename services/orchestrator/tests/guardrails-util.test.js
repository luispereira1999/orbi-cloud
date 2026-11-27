/**
 * Testes unitários das regras de segurança (guardrails) das ações.
 *
 * O máximo de réplicas vem do 'tests/setup.js' (MAX_REPLICAS=5).
 *
 * @updatedAt  26-11-2026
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
   const original = process.env.MAX_REPLICAS;

   afterEach(() => {
      process.env.MAX_REPLICAS = original;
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
});
