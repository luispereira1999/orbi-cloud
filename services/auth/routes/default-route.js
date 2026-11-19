/**
 * Contém a assinatura da rota padrão da API.
 *
 * @updatedAt  14-10-2026
 */


const express = require('express');
const router = express.Router();

const defaultController = require('../controllers/default-controller');


/**
 * @openapi
 * /api/status/auth:
 *   get:
 *     tags: [Autenticação]
 *     summary: Estado do serviço
 *     description: Confirma que o serviço está online e ligado à base de dados. No serviço, a rota é 'GET /api'; o gateway troca o caminho.
 *     responses:
 *       200:
 *         description: O serviço está online e ligado à base de dados.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'A API está online e ligada à base de dados!', data: [] }
 *       503:
 *         description: O serviço não consegue ligar-se à base de dados, ou está desligado.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 503, success: false, message: 'A API está online, mas não consegue ligar-se à base de dados.' }
 */
router.get('/', defaultController.default);


module.exports = router;
