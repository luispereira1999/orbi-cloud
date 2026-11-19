/**
 * Contém a assinatura da rota padrão do gateway.
 *
 * @updatedAt  15-10-2026
 */


const express = require('express');
const router = express.Router();

const defaultController = require('../controllers/default-controller');


/**
 * @openapi
 * /api:
 *   get:
 *     tags: [Gateway]
 *     summary: Estado do gateway
 *     description: Confirma que o gateway está online. O estado de cada microsserviço vê-se em '/api/status/<serviço>'.
 *     responses:
 *       200:
 *         description: O gateway está online.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'O gateway está online!', data: [] }
 */
router.get('/', defaultController.default);


module.exports = router;
