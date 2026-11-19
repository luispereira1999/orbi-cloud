/**
 * Contém as assinaturas das rotas das zonas de operação.
 *
 * @updatedAt  24-10-2026
 */


const express = require('express');
const router = express.Router();

const zoneController = require('../controllers/zone-controller');
const authMiddleware = require('../middlewares/auth-middleware');


/**
 * @openapi
 * /api/zones:
 *   get:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Listar as zonas de operação
 *     description: Devolve todas as zonas, com a região e o contorno, da criada primeiro para a mais recente. Os perfis customer, manager e admin podem usar esta rota.
 *     responses:
 *       200:
 *         description: Lista de zonas.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Zonas obtidas com sucesso!', data: [{ id: '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', name: 'Funchal Centro', region: 'Madeira', boundary: [{ latitude: 32.6520, longitude: -16.9150 }, { latitude: 32.6520, longitude: -16.9000 }, { latitude: 32.6450, longitude: -16.9000 }, { latitude: 32.6450, longitude: -16.9150 }], createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:00:00' }] }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         description: Erro inesperado no servidor.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 500, success: false, message: 'Ocorreu um erro no servidor.' }
 */
router.get('/', [authMiddleware.checkToken, authMiddleware.checkRole('customer', 'manager', 'admin')], zoneController.getZones);


/**
 * @openapi
 * /api/zones:
 *   post:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Criar uma zona de operação
 *     description: Cria uma zona com o nome (único), a região (Madeira ou Açores, define o IVA) e o contorno (pelo menos 3 pontos). Só o perfil admin pode usar esta rota.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { name: 'Funchal Centro', region: 'Madeira', boundary: [{ latitude: 32.6520, longitude: -16.9150 }, { latitude: 32.6520, longitude: -16.9000 }, { latitude: 32.6450, longitude: -16.9000 }, { latitude: 32.6450, longitude: -16.9150 }] }
 *     responses:
 *       201:
 *         description: Zona criada.
 *         content:
 *           application/json:
 *             example: { status: 201, success: true, message: 'Zona criada com sucesso!', data: [{ id: '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', name: 'Funchal Centro', region: 'Madeira', boundary: [{ latitude: 32.6520, longitude: -16.9150 }, { latitude: 32.6520, longitude: -16.9000 }, { latitude: 32.6450, longitude: -16.9000 }], createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:00:00' }] }
 *       400:
 *         description: Nome, região ou contorno em falta ou inválidos, ou região que não existe.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O contorno deve ter pelo menos 3 pontos.' }
 *       409:
 *         description: Já existe uma zona com este nome.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Já existe uma zona com este nome.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         description: Erro inesperado no servidor.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 500, success: false, message: 'Ocorreu um erro no servidor.' }
 */
router.post('/', [authMiddleware.checkToken, authMiddleware.checkRole('admin')], zoneController.createZone);


/**
 * @openapi
 * /api/zones/{zoneId}:
 *   put:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Alterar uma zona de operação
 *     description: Substitui o nome, a região e o contorno de uma zona (os três obrigatórios). Não se removem zonas. Só o perfil admin pode usar esta rota.
 *     parameters:
 *       - in: path
 *         name: zoneId
 *         required: true
 *         description: ID (UUID) da zona.
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { name: 'Funchal Centro e Lido', region: 'Madeira', boundary: [{ latitude: 32.6520, longitude: -16.9300 }, { latitude: 32.6520, longitude: -16.9000 }, { latitude: 32.6400, longitude: -16.9000 }, { latitude: 32.6400, longitude: -16.9300 }] }
 *     responses:
 *       200:
 *         description: Zona alterada.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Zona alterada com sucesso!', data: [{ id: '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', name: 'Funchal Centro e Lido', region: 'Madeira', boundary: [{ latitude: 32.6520, longitude: -16.9300 }, { latitude: 32.6520, longitude: -16.9000 }, { latitude: 32.6400, longitude: -16.9000 }], createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:30:00' }] }
 *       400:
 *         description: ID inválido, ou nome, região ou contorno em falta ou inválidos, ou região que não existe.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'A região não existe.' }
 *       404:
 *         description: A zona não existe.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A zona não existe.' }
 *       409:
 *         description: Já existe outra zona com este nome.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Já existe uma zona com este nome.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         description: Erro inesperado no servidor.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 500, success: false, message: 'Ocorreu um erro no servidor.' }
 */
router.put('/:zoneId', [authMiddleware.checkToken, authMiddleware.checkRole('admin')], zoneController.updateZone);


module.exports = router;
