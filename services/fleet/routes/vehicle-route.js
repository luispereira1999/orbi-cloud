/**
 * Contém as assinaturas das rotas das bicicletas.
 *
 * @updatedAt  19-11-2026
 */


const express = require('express');
const router = express.Router();

const vehicleController = require('../controllers/vehicle-controller');
const interventionController = require('../controllers/intervention-controller');
const authMiddleware = require('../middlewares/auth-middleware');


/**
 * @openapi
 * /api/vehicles:
 *   get:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Listar as bicicletas
 *     description: Devolve todas as bicicletas do inventário (sem as retiradas), ordenadas pelo código. Cada uma traz os motivos da sinalização para intervenção em 'flagReasons' ('low_battery' abaixo de 20%, 'outside_zone' fora de todas as zonas); vazio se não estiver sinalizada. Só o perfil manager pode usar esta rota.
 *     responses:
 *       200:
 *         description: Lista de bicicletas.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Bicicletas obtidas com sucesso!', data: [{ id: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', code: 'ORB-0001', status: 'available', battery: 12, latitude: 32.6505, longitude: -16.9088, createdAt: '2026-10-18 10:00:00', updatedAt: '2026-10-18 10:00:00', flagReasons: ['low_battery'] }] }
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
router.get('/', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], vehicleController.getVehicles);


/**
 * @openapi
 * /api/vehicles:
 *   post:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Adicionar uma bicicleta
 *     description: Adiciona uma bicicleta ao inventário só com o código (a bateria e a localização chegam pela telemetria). O código é guardado sem espaços e em maiúsculas. Só o perfil manager pode usar esta rota.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { code: 'ORB-0427' }
 *     responses:
 *       201:
 *         description: Bicicleta adicionada (fica disponível, sem bateria nem localização).
 *         content:
 *           application/json:
 *             example: { status: 201, success: true, message: 'Bicicleta adicionada com sucesso!', data: [{ id: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', code: 'ORB-0427', status: 'available', battery: null, latitude: null, longitude: null, createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:00:00' }] }
 *       400:
 *         description: Código em falta ou com o formato errado.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O código deve ter o formato ORB-0000 (ex: ORB-0427).' }
 *       409:
 *         description: Já existe uma bicicleta com este código (incluindo as retiradas).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Já existe uma bicicleta com este código.' }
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
router.post('/', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], vehicleController.createVehicle);


// esta rota tem de ficar antes das rotas com ':vehicleId',
// senão o Express leria 'available' como se fosse o ID de uma bicicleta

/**
 * @openapi
 * /api/vehicles/available:
 *   get:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Bicicletas disponíveis perto do cliente
 *     description: Devolve as bicicletas que aparecem no mapa do cliente (disponíveis, com 20% de bateria ou mais e dentro de uma zona de operação) a menos de 'radius' metros da localização, da mais perto para a mais longe, com a distância em metros. Só o perfil customer pode usar esta rota.
 *     parameters:
 *       - in: query
 *         name: lat
 *         required: true
 *         description: Latitude do cliente (-90 a 90).
 *         schema: { type: number, example: 32.6490 }
 *       - in: query
 *         name: lng
 *         required: true
 *         description: Longitude do cliente (-180 a 180).
 *         schema: { type: number, example: -16.9080 }
 *       - in: query
 *         name: radius
 *         required: true
 *         description: Raio da pesquisa, em metros (até 10000).
 *         schema: { type: number, example: 1000 }
 *     responses:
 *       200:
 *         description: Lista de bicicletas disponíveis (vazia se não houver nenhuma).
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Bicicletas disponíveis obtidas com sucesso!', data: [{ id: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', code: 'ORB-0427', status: 'available', battery: 80, latitude: 32.6505, longitude: -16.9088, createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:10:00', distance: 184 }] }
 *       400:
 *         description: lat, lng ou radius em falta ou fora dos limites.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O raio (radius) deve ser um número de metros maior do que 0 e até 10000.' }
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
router.get('/available', [authMiddleware.checkToken, authMiddleware.checkRole('customer')], vehicleController.getAvailableVehicles);


// as rotas com ':vehicleId' ficam no fim (ver o comentário acima)


/**
 * @openapi
 * /api/vehicles/{vehicleId}:
 *   get:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Ver uma bicicleta
 *     description: Devolve uma bicicleta do inventário (sem as retiradas). Usada pela aplicação depois de ler o código QR, que tem o ID da bicicleta. Só os perfis customer e manager podem usar esta rota.
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: A bicicleta.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Bicicleta obtida com sucesso!', data: [{ id: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', code: 'ORB-0427', status: 'available', battery: 80, latitude: 32.6505, longitude: -16.9088, createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:00:00' }] }
 *       400:
 *         description: O ID não é um UUID.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O ID da bicicleta não é válido.' }
 *       404:
 *         description: A bicicleta não existe (ou foi retirada).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A bicicleta não existe.' }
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
router.get('/:vehicleId', [authMiddleware.checkToken, authMiddleware.checkRole('customer', 'manager')], vehicleController.getVehicle);


/**
 * @openapi
 * /api/vehicles/{vehicleId}:
 *   patch:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Alterar o código de uma bicicleta
 *     description: Altera o código de uma bicicleta do inventário. O código é guardado sem espaços e em maiúsculas. Só o perfil manager pode usar esta rota.
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { code: 'ORB-0428' }
 *     responses:
 *       200:
 *         description: Bicicleta alterada.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Bicicleta alterada com sucesso!', data: [{ id: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', code: 'ORB-0428', status: 'available', battery: 80, latitude: 32.6505, longitude: -16.9088, createdAt: '2026-10-23 18:00:00', updatedAt: '2026-10-23 18:30:00' }] }
 *       400:
 *         description: O ID não é um UUID, ou o código está em falta ou tem o formato errado.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O código deve ter o formato ORB-0000 (ex: ORB-0427).' }
 *       404:
 *         description: A bicicleta não existe (ou foi retirada).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A bicicleta não existe.' }
 *       409:
 *         description: O código novo já é de outra bicicleta (incluindo as retiradas).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Já existe uma bicicleta com este código.' }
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
router.patch('/:vehicleId', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], vehicleController.updateVehicle);


/**
 * @openapi
 * /api/vehicles/{vehicleId}:
 *   delete:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Retirar uma bicicleta do inventário
 *     description: Retira uma bicicleta do inventário (soft delete, para manter o histórico). Recusa se tiver uma intervenção aberta. O código continua ocupado. Só o perfil manager pode usar esta rota.
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Bicicleta retirada.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Bicicleta retirada do inventário com sucesso!', data: [] }
 *       400:
 *         description: O ID não é um UUID.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O ID da bicicleta não é válido.' }
 *       404:
 *         description: A bicicleta não existe (ou já foi retirada).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A bicicleta não existe.' }
 *       409:
 *         description: A bicicleta tem uma intervenção aberta.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Esta bicicleta tem uma intervenção aberta. Fecha a intervenção antes de a retirar.' }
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
router.delete('/:vehicleId', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], vehicleController.deleteVehicle);


/**
 * @openapi
 * /api/vehicles/{vehicleId}/telemetry:
 *   post:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Receber a telemetria de uma bicicleta
 *     description: Guarda o nível de bateria e a localização enviados pelo equipamento da bicicleta. Os três campos são obrigatórios e têm de ser números. Só a própria bicicleta pode usar esta rota (token de veículo, com o ID da bicicleta do endereço).
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { battery: 74, latitude: 32.6505, longitude: -16.9088 }
 *     responses:
 *       200:
 *         description: Telemetria guardada.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Telemetria recebida com sucesso!', data: [] }
 *       400:
 *         description: O ID não é um UUID, ou a bateria, a latitude ou a longitude estão em falta ou fora dos limites.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'A bateria deve ser um número inteiro de 0 a 100.' }
 *       404:
 *         description: A bicicleta não existe (ou foi retirada).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A bicicleta não existe.' }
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
router.post('/:vehicleId/telemetry', [authMiddleware.checkToken, authMiddleware.checkVehicle], vehicleController.receiveTelemetry);

/**
 * @openapi
 * /api/vehicles/{vehicleId}/interventions:
 *   get:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Ver as intervenções de uma bicicleta
 *     description: Devolve o histórico de intervenções de uma bicicleta, com a aberta primeiro e depois as fechadas, da mais recente para a mais antiga. Uma intervenção aberta tem 'closedAt' vazio. O nome do gestor obtém-se na Autenticação, com 'GET /api/users?ids='. Só o perfil manager pode usar esta rota.
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Lista de intervenções (vazia se a bicicleta ainda não teve nenhuma).
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Intervenções obtidas com sucesso!', data: [{ id: '8e4f1a2b-3c5d-4e6f-9a7b-0c1d2e3f4a5b', vehicleId: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', type: 'charging', note: 'Bateria a 12%', managerId: '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', createdAt: '2026-10-24 10:00:00', closedAt: null, updatedAt: '2026-10-24 10:00:00' }] }
 *       400:
 *         description: O ID não é um UUID.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O ID da bicicleta não é válido.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: A bicicleta não existe (ou foi retirada).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A bicicleta não existe.' }
 *       500:
 *         description: Erro inesperado no servidor.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 500, success: false, message: 'Ocorreu um erro no servidor.' }
 */
router.get('/:vehicleId/interventions', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], interventionController.getInterventions);


/**
 * @openapi
 * /api/vehicles/{vehicleId}/interventions:
 *   post:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Abrir uma intervenção
 *     description: Abre uma intervenção de manutenção (carregamento, reparação ou reposicionamento) numa bicicleta. A bicicleta fica fora de serviço até a intervenção ser fechada. Só se abre numa bicicleta disponível. O gestor que a abre fica registado. Só o perfil manager pode usar esta rota.
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { type: 'charging', note: 'Bateria a 12%, levar para o armazém' }
 *     responses:
 *       201:
 *         description: Intervenção aberta (a bicicleta passou a fora de serviço).
 *         content:
 *           application/json:
 *             example: { status: 201, success: true, message: 'Intervenção aberta com sucesso!', data: [{ id: '8e4f1a2b-3c5d-4e6f-9a7b-0c1d2e3f4a5b', vehicleId: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', type: 'charging', note: 'Bateria a 12%, levar para o armazém', managerId: '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', createdAt: '2026-10-24 10:00:00', closedAt: null, updatedAt: '2026-10-24 10:00:00' }] }
 *       400:
 *         description: ID inválido, tipo em falta ou que não existe, ou nota inválida.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O tipo tem de ser um destes: charging, repair, repositioning.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: A bicicleta não existe (ou foi retirada).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A bicicleta não existe.' }
 *       409:
 *         description: A bicicleta já tem uma intervenção aberta.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Esta bicicleta já tem uma intervenção aberta.' }
 *       500:
 *         description: Erro inesperado no servidor.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 500, success: false, message: 'Ocorreu um erro no servidor.' }
 */
router.post('/:vehicleId/interventions', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], interventionController.openIntervention);

/**
 * @openapi
 * /api/vehicles/{vehicleId}/interventions/{interventionId}/close:
 *   post:
 *     tags: [Frota]
 *     security:
 *       - bearerAuth: []
 *     summary: Fechar uma intervenção
 *     description: Fecha uma intervenção aberta e a bicicleta volta a ficar disponível (mesmo abaixo de 20% de bateria ou fora de uma zona; nesse caso continua sinalizada). Qualquer gestor pode fechar; não se guarda quem fechou. Só o perfil manager pode usar esta rota.
 *     parameters:
 *       - in: path
 *         name: vehicleId
 *         required: true
 *         description: ID (UUID) da bicicleta.
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: interventionId
 *         required: true
 *         description: ID (UUID) da intervenção.
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Intervenção fechada, com a data de fecho.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Intervenção fechada com sucesso!', data: [{ id: '8e4f1a2b-3c5d-4e6f-9a7b-0c1d2e3f4a5b', vehicleId: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', type: 'charging', note: 'Bateria a 12%', managerId: '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', createdAt: '2026-10-24 10:00:00', closedAt: '2026-10-24 11:30:00', updatedAt: '2026-10-24 11:30:00' }] }
 *       400:
 *         description: Um dos IDs não é um UUID.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O ID da intervenção não é válido.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: A intervenção não existe, ou não é desta bicicleta.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 404, success: false, message: 'A intervenção não existe.' }
 *       409:
 *         description: A intervenção já está fechada.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Esta intervenção já está fechada.' }
 *       500:
 *         description: Erro inesperado no servidor.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 500, success: false, message: 'Ocorreu um erro no servidor.' }
 */
router.post('/:vehicleId/interventions/:interventionId/close', [authMiddleware.checkToken, authMiddleware.checkRole('manager')], interventionController.closeIntervention);


module.exports = router;