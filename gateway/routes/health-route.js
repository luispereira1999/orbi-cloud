/**
 * Contém as assinaturas das rotas das verificações de saúde (probes) do Kubernetes.
 *
 * São públicas (não exigem token) e ficam fora de '/api'.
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
 *     summary: O gateway está a correr (liveness)
 *     description: Usada pelo Kubernetes. Se falhar, o Kubernetes reinicia o container. Responde sempre 200. As rotas '/health' dos microsserviços não são encaminhadas pelo gateway.
 *     responses:
 *       200:
 *         description: O gateway está a correr.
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
 *     summary: O gateway está pronto (readiness)
 *     description: Usada pelo Kubernetes. Se falhar, o Kubernetes deixa de lhe enviar pedidos. Responde sempre 200, porque o gateway não tem base de dados e não depende de um microsserviço estar disponível.
 *     responses:
 *       200:
 *         description: O gateway está pronto para receber pedidos.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'O serviço está pronto para receber pedidos.', data: [] }
 */
router.get('/ready', healthController.ready);


module.exports = router;
