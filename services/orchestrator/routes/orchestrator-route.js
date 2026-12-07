/**
 * Contém as assinaturas das rotas do Orquestrador (só para o administrador).
 *
 * @updatedAt  07-12-2026
 */


const express = require('express');
const router = express.Router();

const orchestratorController = require('../controllers/orchestrator-controller');
const { checkToken, checkRole } = require('../middlewares/auth-middleware');


/**
 * @openapi
 * /api/orchestrator/plan:
 *   post:
 *     tags: [Orquestrador]
 *     summary: Criar o plano de uma instrução
 *     description: >
 *       O modelo de linguagem traduz a instrução numa ação, que é validada pelas regras de segurança e pelo cluster (dry-run), sem alterar nada.
 *       Uma ação recusada também é um plano, com 'allowed' a false e o motivo em 'reason'.
 *       Ações: escalar ('scale'), criar ou alterar o escalamento automático ('hpa'), desativá-lo ('hpaOff'), mudar os recursos ('resources')
 *       e limitar o processador e a memória máximos de cada container do namespace ('limitRange').
 *       No HPA, os valores que o administrador não disser ficam com os do HPA atual (ou, sem HPA, mínimo 1 e processador a 70%);
 *       nos recursos, ficam com os atuais do Deployment (processador em milésimos de núcleo e memória em MiB);
 *       no LimitRange, ficam com os do LimitRange atual (ou, sem LimitRange, com os mínimos da configuração). O plano devolve a ação completa.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           examples:
 *             escalar:
 *               summary: Escalar
 *               value: { instruction: 'Escala a frota para 3 réplicas' }
 *             hpa:
 *               summary: HPA
 *               value: { instruction: 'Põe a frota a escalar sozinha até 4 réplicas' }
 *             hpaOff:
 *               summary: Desativar o HPA
 *               value: { instruction: 'Desliga o escalamento automático da frota' }
 *             resources:
 *               summary: Mudar recursos
 *               value: { instruction: 'Põe a frota com meio núcleo de processador máximo' }
 *             limitRange:
 *               summary: LimitRange
 *               value: { instruction: 'Limita cada container do namespace a 3 núcleos' }
 *     responses:
 *       200:
 *         description: Plano criado (a ação pode ter sido permitida ou recusada).
 *         content:
 *           application/json:
 *             examples:
 *               escalar:
 *                 summary: Escalar
 *                 value:
 *                   status: 200
 *                   success: true
 *                   message: 'Plano criado.'
 *                   data:
 *                     - instruction: 'Escala a frota para 3 réplicas'
 *                       action: { action: 'scale', component: 'fleet', replicas: 3 }
 *                       allowed: true
 *                       manifest: { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'fleet', namespace: 'orbi' }, spec: { replicas: 3 } }
 *                       currentValue: 1
 *                       newValue: 3
 *               hpa:
 *                 summary: HPA (novo, com os valores de omissão)
 *                 value:
 *                   status: 200
 *                   success: true
 *                   message: 'Plano criado.'
 *                   data:
 *                     - instruction: 'Põe a frota a escalar sozinha até 4 réplicas'
 *                       action: { action: 'hpa', component: 'fleet', minReplicas: 1, maxReplicas: 4, cpuPercent: 70 }
 *                       allowed: true
 *                       manifest:
 *                         apiVersion: 'autoscaling/v2'
 *                         kind: 'HorizontalPodAutoscaler'
 *                         metadata: { name: 'fleet', namespace: 'orbi' }
 *                         spec:
 *                           scaleTargetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: 'fleet' }
 *                           minReplicas: 1
 *                           maxReplicas: 4
 *                           metrics: [{ type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: 70 } } }]
 *                       currentValue: null
 *                       newValue: { minReplicas: 1, maxReplicas: 4, cpuPercent: 70 }
 *               hpaOff:
 *                 summary: Desativar o HPA
 *                 value:
 *                   status: 200
 *                   success: true
 *                   message: 'Plano criado.'
 *                   data:
 *                     - instruction: 'Desliga o escalamento automático da frota'
 *                       action: { action: 'hpaOff', component: 'fleet' }
 *                       allowed: true
 *                       manifest: { apiVersion: 'autoscaling/v2', kind: 'HorizontalPodAutoscaler', metadata: { name: 'fleet', namespace: 'orbi' } }
 *                       currentValue: { minReplicas: 1, maxReplicas: 4, cpuPercent: 70 }
 *                       newValue: null
 *               resources:
 *                 summary: Mudar recursos (os valores não ditos ficam como estão)
 *                 value:
 *                   status: 200
 *                   success: true
 *                   message: 'Plano criado.'
 *                   data:
 *                     - instruction: 'Põe a frota com meio núcleo de processador máximo'
 *                       action: { action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 }
 *                       allowed: true
 *                       manifest:
 *                         apiVersion: 'apps/v1'
 *                         kind: 'Deployment'
 *                         metadata: { name: 'fleet', namespace: 'orbi' }
 *                         spec:
 *                           template:
 *                             spec:
 *                               containers: [{ name: 'fleet', resources: { requests: { cpu: '100m', memory: '128Mi' }, limits: { cpu: '500m', memory: '256Mi' } } }]
 *                       currentValue: { cpuRequest: 100, cpuLimit: 250, memoryRequest: 128, memoryLimit: 256 }
 *                       newValue: { cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 }
 *               limitRange:
 *                 summary: LimitRange (novo, a memória não dita fica com o mínimo)
 *                 value:
 *                   status: 200
 *                   success: true
 *                   message: 'Plano criado.'
 *                   data:
 *                     - instruction: 'Limita cada container do namespace a 3 núcleos'
 *                       action: { action: 'limitRange', cpuLimit: 3000, memoryLimit: 4096 }
 *                       allowed: true
 *                       manifest:
 *                         apiVersion: 'v1'
 *                         kind: 'LimitRange'
 *                         metadata: { name: 'orbi-limits', namespace: 'orbi' }
 *                         spec:
 *                           limits: [{ type: 'Container', max: { cpu: '3000m', memory: '4096Mi' } }]
 *                       currentValue: null
 *                       newValue: { cpuLimit: 3000, memoryLimit: 4096 }
 *               recusada:
 *                 summary: Recusada (componente com HPA)
 *                 value:
 *                   status: 200
 *                   success: true
 *                   message: 'Plano criado.'
 *                   data:
 *                     - instruction: 'Escala o gateway para 3 réplicas'
 *                       action: { action: 'scale', component: 'gateway', replicas: 3 }
 *                       allowed: false
 *                       reason: 'A API Gateway tem escalamento automático (HPA). Altere o HPA em vez das réplicas.'
 *       400:
 *         description: A instrução não foi preenchida ou é demasiado longa.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'A instrução não foi preenchida.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       502:
 *         description: O modelo de linguagem devolveu uma resposta inválida.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 502, success: false, message: 'O modelo de linguagem devolveu uma resposta inválida.' }
 *       503:
 *         description: O modelo de linguagem ou o cluster Kubernetes estão indisponíveis.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 503, success: false, message: 'O modelo de linguagem está indisponível.' }
 *       504:
 *         description: O modelo de linguagem não respondeu dentro do tempo limite.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 504, success: false, message: 'O modelo de linguagem demorou demasiado tempo a responder.' }
 */
router.post('/plan', [checkToken, checkRole('admin')], orchestratorController.createPlan);


/**
 * @openapi
 * /api/orchestrator/apply:
 *   post:
 *     tags: [Orquestrador]
 *     summary: Aplicar a ação de um plano
 *     description: >
 *       Recebe a ação do plano, volta a validá-la (o cluster pode ter mudado) e, se for permitida, aplica-a no cluster.
 *       Só se usa a ação: o manifesto é construído outra vez, a partir dela. No HPA, envia-se a ação completa que veio no plano.
 *       Ao desativar o HPA ('hpaOff'), o HPA do componente é apagado (é a única ação que apaga alguma coisa).
 *       Cada alteração aplicada fica nos registos do serviço, com o administrador que a pediu.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           examples:
 *             escalar:
 *               summary: Escalar
 *               value: { action: { action: 'scale', component: 'fleet', replicas: 3 } }
 *             hpa:
 *               summary: HPA
 *               value: { action: { action: 'hpa', component: 'fleet', minReplicas: 1, maxReplicas: 4, cpuPercent: 70 } }
 *             hpaOff:
 *               summary: Desativar o HPA
 *               value: { action: { action: 'hpaOff', component: 'fleet' } }
 *             resources:
 *               summary: Mudar recursos
 *               value: { action: { action: 'resources', component: 'fleet', cpuRequest: 100, cpuLimit: 500, memoryRequest: 128, memoryLimit: 256 } }
 *             limitRange:
 *               summary: LimitRange
 *               value: { action: { action: 'limitRange', cpuLimit: 3000, memoryLimit: 4096 } }
 *     responses:
 *       200:
 *         description: A alteração foi aplicada.
 *         content:
 *           application/json:
 *             example:
 *               status: 200
 *               success: true
 *               message: 'A alteração foi aplicada.'
 *               data:
 *                 - action: { action: 'scale', component: 'fleet', replicas: 3 }
 *                   allowed: true
 *                   manifest: { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'fleet', namespace: 'orbi' }, spec: { replicas: 3 } }
 *                   currentValue: 1
 *                   newValue: 3
 *       400:
 *         description: A ação não foi enviada, ou não é permitida (o motivo vem na mensagem).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'Diga o número máximo de réplicas.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       502:
 *         description: O cluster recusou a alteração.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 502, success: false, message: 'O cluster recusou a alteração.' }
 *       503:
 *         description: O cluster Kubernetes está indisponível.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 503, success: false, message: 'O cluster Kubernetes está indisponível.' }
 */
router.post('/apply', [checkToken, checkRole('admin')], orchestratorController.applyPlan);


module.exports = router;
