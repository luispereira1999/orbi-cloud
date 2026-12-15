/**
 * Contém as assinaturas das rotas das verificações de saúde (probes) do Kubernetes.
 *
 * Ficam fora de '/api' e não passam pelo gateway: o Kubernetes chama-as diretamente na porta do container.
 *
 * @updatedAt  11-12-2026
 */


const express = require('express');
const router = express.Router();

const healthController = require('../controllers/health-controller');


/**
 * @openapi
 * /health/live:
 *   get:
 *     tags: [Saúde]
 *     summary: O serviço está a correr (liveness)
 *     description: Usada pelo Kubernetes, diretamente na porta do serviço (não passa pelo gateway). Se falhar, o Kubernetes reinicia o container. Responde sempre 200, mesmo sem base de dados.
 *     responses:
 *       200:
 *         description: O serviço está a correr.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'O serviço está a correr.', data: [] }
 */
router.get('/live', healthController.live);


/**
 * @openapi
 * /health/ready:
 *   get:
 *     tags: [Saúde]
 *     summary: O serviço está pronto (readiness)
 *     description: Usada pelo Kubernetes, diretamente na porta do serviço (não passa pelo gateway). Se falhar, o Kubernetes deixa de lhe enviar pedidos. Só responde 200 quando a base de dados responde.
 *     responses:
 *       200:
 *         description: O serviço está pronto para receber pedidos.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'O serviço está pronto para receber pedidos.', data: [] }
 *       503:
 *         description: O serviço não consegue ligar-se à base de dados.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 503, success: false, message: 'O serviço não está pronto: não consegue ligar-se à base de dados.' }
 */
router.get('/ready', healthController.ready);


module.exports = router;
