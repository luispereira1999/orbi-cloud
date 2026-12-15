/**
 * Testes unitários das rotas do Orquestrador ('/plan' e '/apply').
 *
 * O modelo de linguagem e os passos de validação ('plan-service') são substituídos por falsos.
 *
 * @updatedAt  27-11-2026
 */


jest.mock('../services/ollama-service', () => ({ interpretInstruction: jest.fn() }));
jest.mock('../services/plan-service', () => ({ checkPlan: jest.fn(), applyPlan: jest.fn() }));

const OllamaService = require('../services/ollama-service');
const PlanService = require('../services/plan-service');
const { createPlan, applyPlan } = require('../controllers/orchestrator-controller');
const { createResponse, getBody, validId } = require('./helpers');


const action = { action: 'scale', component: 'fleet', replicas: 3 };
const allowedPlan = { allowed: true, action: action, manifest: { kind: 'Deployment' }, currentValue: 1, newValue: 3 };

/**
 * Criar um erro com um nome próprio (como os do 'ollama-service' e do 'kubernetes-service').
 *
 * @param   String  name  nome do erro
 * @return  Error: o erro criado
 */
function namedError(name) {
   const error = new Error(name);
   error.name = name;
   return error;
}


describe('createPlan', () => {
   /**
    * Correr o 'createPlan' com um corpo.
    *
    * @param   Object  body  corpo do pedido
    * @return  Object: resposta falsa
    */
   async function runCreatePlan(body) {
      const response = createResponse();
      await createPlan({ body: body, user: { id: validId, role: 'admin' } }, response);
      return response;
   }

   beforeEach(() => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      OllamaService.interpretInstruction.mockResolvedValue({ value: action });
      PlanService.checkPlan.mockResolvedValue({ value: allowedPlan });
   });

   test('devolve o plano com a instrução, a ação e o resultado da validação', async () => {
      const response = await runCreatePlan({ instruction: '  Escala a frota para 3 réplicas  ' });

      expect(OllamaService.interpretInstruction).toHaveBeenCalledWith('Escala a frota para 3 réplicas');
      expect(PlanService.checkPlan).toHaveBeenCalledWith(action);
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data).toEqual([{ instruction: 'Escala a frota para 3 réplicas', action: action, ...allowedPlan }]);
   });

   test('uma ação recusada também é um plano (200, com o motivo)', async () => {
      PlanService.checkPlan.mockResolvedValue({ value: { allowed: false, reason: 'O número de réplicas tem de estar entre 1 e 5.' } });

      const response = await runCreatePlan({ instruction: 'Põe a frota com 50 réplicas' });

      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).data[0]).toMatchObject({ allowed: false, reason: 'O número de réplicas tem de estar entre 1 e 5.' });
   });

   test.each([
      [undefined],
      [{}],
      [{ instruction: '' }],
      [{ instruction: '   ' }],
      [{ instruction: 42 }]
   ])('sem uma instrução responde 400 (%p)', async (body) => {
      const response = await runCreatePlan(body);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('A instrução não foi preenchida.');
      expect(OllamaService.interpretInstruction).not.toHaveBeenCalled();
   });

   test('uma instrução com mais de 500 caracteres responde 400', async () => {
      const response = await runCreatePlan({ instruction: 'a'.repeat(501) });

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('A instrução deve ter no máximo 500 caracteres.');
   });

   test.each([
      ['ModelUnavailableError', 503, 'O modelo de linguagem está indisponível.'],
      ['TimeoutError', 504, 'O modelo de linguagem demorou demasiado tempo a responder.'],
      ['ModelResponseError', 502, 'O modelo de linguagem devolveu uma resposta inválida.']
   ])('um %s do modelo responde %i', async (name, code, message) => {
      OllamaService.interpretInstruction.mockRejectedValue(namedError(name));

      const response = await runCreatePlan({ instruction: 'Escala a frota para 3 réplicas' });

      expect(response.status).toHaveBeenCalledWith(code);
      expect(getBody(response).message).toBe(message);
   });

   test('com o cluster indisponível responde 503', async () => {
      PlanService.checkPlan.mockRejectedValue(namedError('ClusterUnavailableError'));

      const response = await runCreatePlan({ instruction: 'Escala a frota para 3 réplicas' });

      expect(response.status).toHaveBeenCalledWith(503);
      expect(getBody(response).message).toBe('O cluster Kubernetes está indisponível.');
   });

   test('outro erro responde 500 sem detalhes', async () => {
      PlanService.checkPlan.mockRejectedValue(new Error('inesperado'));

      const response = await runCreatePlan({ instruction: 'Escala a frota para 3 réplicas' });

      expect(response.status).toHaveBeenCalledWith(500);
      expect(getBody(response).message).toBe('Ocorreu um erro no servidor.');
   });
});


describe('applyPlan', () => {
   /**
    * Correr o 'applyPlan' com um corpo.
    *
    * @param   Object  body  corpo do pedido
    * @return  Object: resposta falsa
    */
   async function runApplyPlan(body) {
      const response = createResponse();
      await applyPlan({ body: body, user: { id: validId, role: 'admin' } }, response);
      return response;
   }

   beforeEach(() => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest.spyOn(console, 'log').mockImplementation(() => {});
      PlanService.applyPlan.mockResolvedValue({ value: allowedPlan });
   });

   test('aplica a ação e responde 200 com o resultado', async () => {
      const response = await runApplyPlan({ action: action });

      expect(PlanService.applyPlan).toHaveBeenCalledWith(action);
      expect(response.status).toHaveBeenCalledWith(200);
      expect(getBody(response).message).toBe('A alteração foi aplicada.');
      expect(getBody(response).data).toEqual([{ action: action, ...allowedPlan }]);
   });

   test('regista a alteração aplicada com o administrador que a pediu', async () => {
      await runApplyPlan({ action: action });

      expect(console.log).toHaveBeenCalledWith(expect.stringContaining(`administrador ${validId}`));
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('(1 -> 3)'));
   });

   test('regista a ação completa do plano e os valores do HPA em JSON', async () => {
      const hpaAction = { action: 'hpa', component: 'fleet', minReplicas: 1, maxReplicas: 4, cpuPercent: 70 };
      PlanService.applyPlan.mockResolvedValue({ value: {
         allowed: true,
         action: hpaAction,
         manifest: { kind: 'HorizontalPodAutoscaler' },
         currentValue: null,
         newValue: { minReplicas: 1, maxReplicas: 4, cpuPercent: 70 }
      } });

      await runApplyPlan({ action: { ...hpaAction, minReplicas: null, cpuPercent: null } });

      expect(console.log).toHaveBeenCalledWith(expect.stringContaining(JSON.stringify(hpaAction)));
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('(null -> {"minReplicas":1,"maxReplicas":4,"cpuPercent":70})'));
   });

   test('usa só a ação: um manifesto enviado no pedido é ignorado', async () => {
      await runApplyPlan({ action: action, manifest: { kind: 'Secret' } });

      expect(PlanService.applyPlan).toHaveBeenCalledWith(action);
   });

   test('uma ação não permitida responde 400 com o motivo e não é registada', async () => {
      PlanService.applyPlan.mockResolvedValue({ value: { allowed: false, reason: 'Só se podem alterar a API Gateway, a Autenticação e a Frota.' } });

      const response = await runApplyPlan({ action: { action: 'scale', component: 'orchestrator', replicas: 2 } });

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('Só se podem alterar a API Gateway, a Autenticação e a Frota.');
      expect(console.log).not.toHaveBeenCalled();
   });

   test.each([undefined, {}, { action: null }, { action: 'scale' }, { action: [] }])('sem uma ação responde 400 (%p)', async (body) => {
      const response = await runApplyPlan(body);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(getBody(response).message).toBe('A ação não foi enviada.');
      expect(PlanService.applyPlan).not.toHaveBeenCalled();
   });

   test('o cluster a recusar a alteração a sério responde 502', async () => {
      const error = new Error('HTTP-Code: 500');
      error.code = 500;
      PlanService.applyPlan.mockRejectedValue(error);

      const response = await runApplyPlan({ action: action });

      expect(response.status).toHaveBeenCalledWith(502);
      expect(getBody(response).message).toBe('O cluster recusou a alteração.');
   });

   test('com o cluster indisponível responde 503', async () => {
      PlanService.applyPlan.mockRejectedValue(namedError('ClusterUnavailableError'));

      const response = await runApplyPlan({ action: action });

      expect(response.status).toHaveBeenCalledWith(503);
   });
});
