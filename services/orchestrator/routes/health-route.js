/**
 * Contém as assinaturas das rotas das verificações de saúde (probes) do Kubernetes.
 *
 * Ficam fora de '/api' e não passam pelo gateway: o Kubernetes chama-as diretamente na porta do container.
 *
 * @updatedAt  21-11-2026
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
 *     description: Usada pelo Kubernetes, diretamente na porta do serviço (não passa pelo gateway). Se falhar, o Kubernetes reinicia o container. Responde sempre 200.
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
 *     description: Usada pelo Kubernetes, diretamente na porta do serviço (não passa pelo gateway). Se falhar, o Kubernetes deixa de lhe enviar pedidos. Responde sempre 200, porque o Orquestrador não tem base de dados.
 *     responses:
 *       200:
 *         description: O serviço está pronto para receber pedidos.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'O serviço está pronto para receber pedidos.', data: [] }
 */
router.get('/ready', healthController.ready);


module.exports = router;
