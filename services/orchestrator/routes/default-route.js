/**
 * Contém a assinatura da rota padrão da API.
 *
 * @updatedAt  21-11-2026
 */


const express = require('express');
const router = express.Router();

const defaultController = require('../controllers/default-controller');


/**
 * @openapi
 * /api/status/orchestrator:
 *   get:
 *     tags: [Orquestrador]
 *     summary: Estado do serviço
 *     description: Confirma que o serviço está online. No serviço, a rota é 'GET /api'; o gateway troca o caminho.
 *     responses:
 *       200:
 *         description: O serviço está online.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'A API está online!', data: [] }
 */
router.get('/', defaultController.default);


module.exports = router;
