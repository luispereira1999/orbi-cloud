/**
 * Testes unitários do pedido ao modelo de linguagem (Ollama).
 *
 * O 'fetch' é substituído por um falso: não há rede nem modelo.
 * O endereço, o modelo e o tempo limite vêm do 'tests/setup.js'.
 *
 * @updatedAt  07-12-2026
 */


const { interpretInstruction } = require('../services/ollama-service');
const { systemPrompt, actionSchema } = require('../utils/prompt-util');


/**
 * Substituir o 'fetch' por um falso, que responde como o Ollama com o texto indicado.
 *
 * @param   String  content  texto da resposta do modelo
 * @return  void
 */
function mockModelResponse(content) {
   global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content } }] })
   });
}


describe('interpretInstruction', () => {
   test('envia ao Ollama o modelo, a instrução, a mensagem de sistema, o esquema e a temperatura 0', async () => {
      mockModelResponse('{"action": "scale", "component": "fleet", "replicas": 3}');

      await interpretInstruction('Escala a frota para 3 réplicas');

      const [url, options] = global.fetch.mock.calls[0];
      const body = JSON.parse(options.body);

      expect(url).toBe('http://ollama.test:11434/v1/chat/completions');
      expect(options.method).toBe('POST');
      expect(body.model).toBe('modelo-de-teste');
      expect(body.temperature).toBe(0);
      expect(body.messages).toEqual([
         { role: 'system', content: systemPrompt },
         { role: 'user', content: 'Escala a frota para 3 réplicas' }
      ]);
      expect(body.response_format).toEqual({
         type: 'json_schema',
         json_schema: { name: 'action', strict: true, schema: actionSchema }
      });
   });

   test('devolve a ação da resposta do modelo', async () => {
      mockModelResponse('{"action": "scale", "component": "fleet", "replicas": 3}');

      const result = await interpretInstruction('Escala a frota para 3 réplicas');

      expect(result.value).toEqual({ action: 'scale', component: 'fleet', replicas: 3 });
   });

   test('devolve só os campos do esquema', async () => {
      mockModelResponse('{"action": "scale", "component": "fleet", "replicas": 3, "namespace": "kube-system"}');

      const result = await interpretInstruction('Escala a frota para 3 réplicas');

      expect(result.value).toEqual({ action: 'scale', component: 'fleet', replicas: 3 });
   });

   test('no escalar, devolve só as réplicas (sem os campos do HPA)', async () => {
      mockModelResponse('{"action": "scale", "component": "fleet", "replicas": 3, "minReplicas": null, "maxReplicas": null, "cpuPercent": null}');

      const result = await interpretInstruction('Escala a frota para 3 réplicas');

      expect(result.value).toEqual({ action: 'scale', component: 'fleet', replicas: 3 });
   });

   test('no HPA, devolve só os campos do HPA, com os valores não ditos a null', async () => {
      mockModelResponse('{"action": "hpa", "component": "gateway", "replicas": null, "minReplicas": null, "maxReplicas": 4, "cpuPercent": 60}');

      const result = await interpretInstruction('Põe o gateway a escalar sozinho até 4 réplicas a 60%');

      expect(result.value).toEqual({ action: 'hpa', component: 'gateway', minReplicas: null, maxReplicas: 4, cpuPercent: 60 });
   });

   test('ao desativar o HPA, devolve só a ação e o componente', async () => {
      mockModelResponse('{"action": "hpaOff", "component": "gateway", "replicas": null, "minReplicas": null, "maxReplicas": null, "cpuPercent": null}');

      const result = await interpretInstruction('Desliga o escalamento automático do gateway');

      expect(result.value).toEqual({ action: 'hpaOff', component: 'gateway' });
   });

   test('ao mudar recursos, devolve só os campos dos recursos, com os valores não ditos a null', async () => {
      mockModelResponse('{"action": "resources", "component": "fleet", "replicas": null, "minReplicas": null, "maxReplicas": null, "cpuPercent": null, "cpuRequest": null, "cpuLimit": 500, "memoryRequest": null, "memoryLimit": 512}');

      const result = await interpretInstruction('Põe a frota com meio núcleo e 512 MB de memória máxima');

      expect(result.value).toEqual({ action: 'resources', component: 'fleet', cpuRequest: null, cpuLimit: 500, memoryRequest: null, memoryLimit: 512 });
   });

   test('no LimitRange, devolve só os dois máximos, sem o componente', async () => {
      mockModelResponse('{"action": "limitRange", "component": "", "replicas": null, "minReplicas": null, "maxReplicas": null, "cpuPercent": null, "cpuRequest": null, "cpuLimit": 3000, "memoryRequest": null, "memoryLimit": null}');

      const result = await interpretInstruction('Nenhum container do namespace pode passar de 3 núcleos');

      expect(result.value).toEqual({ action: 'limitRange', cpuLimit: 3000, memoryLimit: null });
   });

   test('num pedido não reconhecido, devolve só a ação e o componente', async () => {
      mockModelResponse('{"action": "unsupported", "component": "", "replicas": null, "minReplicas": null, "maxReplicas": null, "cpuPercent": null}');

      const result = await interpretInstruction('Reinicia a autenticação');

      expect(result.value).toEqual({ action: 'unsupported', component: '' });
   });

   test('com o Ollama desligado lança um ModelUnavailableError', async () => {
      global.fetch = jest.fn().mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

      await expect(interpretInstruction('Escala a frota para 3 réplicas')).rejects.toMatchObject({ name: 'ModelUnavailableError' });
   });

   test('com uma resposta de erro do Ollama (ex: modelo não descarregado) lança um ModelUnavailableError', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });

      await expect(interpretInstruction('Escala a frota para 3 réplicas')).rejects.toMatchObject({
         name: 'ModelUnavailableError',
         message: 'O Ollama respondeu 404.'
      });
   });

   test('sem resposta dentro do tempo limite lança um TimeoutError', async () => {
      const timeout = new Error('timeout');
      timeout.name = 'TimeoutError';
      global.fetch = jest.fn().mockRejectedValue(timeout);

      await expect(interpretInstruction('Escala a frota para 3 réplicas')).rejects.toMatchObject({ name: 'TimeoutError' });
   });

   test.each([
      ['texto solto', 'Claro! Vou escalar a frota.'],
      ['JSON sem o campo action', '{"component": "fleet"}'],
      ['JSON que não é um objeto', '42'],
      ['resposta vazia', undefined]
   ])('com uma resposta inválida (%s) lança um ModelResponseError', async (description, content) => {
      mockModelResponse(content);

      await expect(interpretInstruction('Escala a frota para 3 réplicas')).rejects.toMatchObject({ name: 'ModelResponseError' });
   });
});


describe('configuração', () => {
   const original = { ...process.env };

   afterEach(() => {
      process.env = { ...original };
   });

   test.each([
      ['OLLAMA_URL', undefined],
      ['OLLAMA_MODEL', undefined],
      ['OLLAMA_TIMEOUT_MS', undefined],
      ['OLLAMA_TIMEOUT_MS', '0'],
      ['OLLAMA_TIMEOUT_MS', 'abc']
   ])('não arranca sem um %s válido (%p)', (name, value) => {
      if (value === undefined)
         delete process.env[name];
      else
         process.env[name] = value;

      expect(() => jest.isolateModules(() => require('../services/ollama-service'))).toThrow(name);
   });
});
