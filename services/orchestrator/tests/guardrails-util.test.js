/**
 * Testes unitários das regras de segurança (guardrails) das ações.
 *
 * O máximo de réplicas vem do 'tests/setup.js' (MAX_REPLICAS=5).
 *
 * @updatedAt  21-11-2026
 */


const { checkAction } = require('../utils/guardrails-util');


describe('checkAction: escalar', () => {
   test.each(['gateway', 'auth', 'fleet'])('permite escalar o componente %s', (component) => {
      expect(checkAction({ action: 'scale', component: component, replicas: 3 })).toEqual({ allowed: true });
   });

   test.each([1, 5])('permite %i réplicas (limite)', (replicas) => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: replicas }).allowed).toBe(true);
   });

   test.each([0, 6, -1, 50])('recusa %i réplicas', (replicas) => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: replicas })).toEqual({
         allowed: false,
         reason: 'O número de réplicas tem de estar entre 1 e 5.'
      });
   });

   test.each([2.5, '3', null, undefined])('recusa réplicas que não são um número inteiro (%p)', (replicas) => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: replicas }).allowed).toBe(false);
   });

   test.each(['orchestrator', 'mysql-auth', 'mysql-fleet', 'ollama', 'frota', '', undefined])('recusa o componente %p', (component) => {
      expect(checkAction({ action: 'scale', component: component, replicas: 2 })).toEqual({
         allowed: false,
         reason: 'Só se podem alterar a API Gateway, a Autenticação e a Frota.'
      });
   });

   test('recusa uma ação com campos a mais (ex: outro namespace)', () => {
      expect(checkAction({ action: 'scale', component: 'fleet', replicas: 2, namespace: 'kube-system' })).toEqual({
         allowed: false,
         reason: 'A ação tem campos inesperados.'
      });
   });
});


describe('checkAction: ações não permitidas', () => {
   test('recusa um pedido que o modelo não reconheceu como uma ação', () => {
      expect(checkAction({ action: 'unsupported', component: '', replicas: 0 })).toEqual({
         allowed: false,
         reason: 'O pedido não corresponde a nenhuma ação permitida.'
      });
   });

   test.each(['delete', 'apagar', 'toString', '__proto__', '', undefined])('recusa a ação %p', (action) => {
      expect(checkAction({ action: action, component: 'fleet', replicas: 2 })).toEqual({
         allowed: false,
         reason: 'A ação não é permitida.'
      });
   });

   test.each([null, undefined, 'scale', 42, []])('recusa uma ação que não é um objeto (%p)', (action) => {
      expect(checkAction(action)).toEqual({ allowed: false, reason: 'A ação não é permitida.' });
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

         expect(check({ action: 'scale', component: 'fleet', replicas: 3 }).allowed).toBe(true);
         expect(check({ action: 'scale', component: 'fleet', replicas: 4 }).reason).toBe('O número de réplicas tem de estar entre 1 e 3.');
      });
   });
});
