/**
 * Contém as assinaturas das rotas da API relacionadas com os utilizadores.
 *
 * @updatedAt  25-10-2026
 */


const express = require('express');
const router = express.Router();

const userController = require('../controllers/user-controller');
const authMiddleware = require('../middlewares/auth-middleware');


/**
 * @openapi
 * /api/users:
 *   get:
 *     tags: [Autenticação]
 *     summary: Listar utilizadores (administrador e gestor)
 *     description: Devolve os utilizadores, incluindo os removidos ('isDeleted'), ordenados pelo nome. Usa-se com 'email' ou com 'ids', não com os dois. Com 'email' (ou sem filtro), o administrador encontra todos e o gestor só os clientes. Com 'ids', devolve utilizadores de qualquer perfil (ex. os gestores que registaram as intervenções).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: email
 *         schema: { type: string, maxLength: 255 }
 *         description: Parte do email (sem distinguir maiúsculas). Vazio devolve todos.
 *         example: ana
 *       - in: query
 *         name: ids
 *         schema: { type: string }
 *         description: Até 100 IDs (UUID), separados por vírgulas. Os que não existem são ignorados. Para mais de 100, fazer vários pedidos (ex. 250 IDs = 3 pedidos, de 100, 100 e 50).
 *         example: 3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c,7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f
 *     responses:
 *       200:
 *         description: Utilizadores obtidos (a lista pode vir vazia).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 200 }
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: 'Utilizadores obtidos com sucesso!' }
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *       400:
 *         description: Os dois filtros ao mesmo tempo, ou ids em falta, a mais ou inválidos.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'Os ids não são válidos.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 */
router.get('/', [authMiddleware.checkToken, authMiddleware.checkUser, authMiddleware.checkRole('admin', 'manager')], userController.getUsers);


/**
 * @openapi
 * /api/users/me:
 *   get:
 *     tags: [Autenticação]
 *     summary: Ver os próprios dados
 *     description: Devolve o utilizador do token, com o perfil que tem agora (e não o que estava no token).
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Utilizador obtido.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 200 }
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: 'Utilizador obtido com sucesso!' }
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get('/me', [authMiddleware.checkToken, authMiddleware.checkUser], userController.getMe);


/**
 * @openapi
 * /api/users/me:
 *   patch:
 *     tags: [Autenticação]
 *     summary: Alterar os próprios dados
 *     description: Altera o nome e o email (os dois são obrigatórios). O email fica em minúsculas e sem espaços. Os outros campos do body são ignorados. O token continua válido, porque não tem o nome nem o email.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email]
 *             properties:
 *               name: { type: string, maxLength: 100 }
 *               email: { type: string, format: email, maxLength: 255 }
 *           example: { name: 'Ana Martins', email: 'ana.martins@exemplo.pt' }
 *     responses:
 *       200:
 *         description: Dados alterados.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 200 }
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: 'Dados alterados com sucesso!' }
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *       400:
 *         description: Campos em falta ou inválidos (as mensagens vêm separadas por ' | ').
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O nome não foi preenchido. | O email não é válido.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       409:
 *         description: O email já é de outro utilizador (mesmo que tenha sido removido).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Este email já está registado.' }
 */
router.patch('/me', [authMiddleware.checkToken, authMiddleware.checkUser], userController.updateMe);


/**
 * @openapi
 * /api/users/me/password:
 *   put:
 *     tags: [Autenticação]
 *     summary: Alterar a própria palavra-passe
 *     description: Exige a palavra-passe atual. O token continua válido (o servidor não guarda os tokens).
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string, minLength: 6, maxLength: 50, description: 'Com pelo menos uma maiúscula, uma minúscula, um número e um caracter especial.' }
 *           example: { currentPassword: 'Segredo1!', newPassword: 'Segredo2!' }
 *     responses:
 *       200:
 *         description: Palavra-passe alterada.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Palavra-passe alterada com sucesso!', data: [] }
 *       400:
 *         description: Campos em falta ou inválidos, ou a palavra-passe atual está errada.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'A palavra-passe atual está errada.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.put('/me/password', [authMiddleware.checkToken, authMiddleware.checkUser], userController.updateMyPassword);


/**
 * @openapi
 * /api/users/me:
 *   delete:
 *     tags: [Autenticação]
 *     summary: Remover a própria conta (cliente)
 *     description: Soft delete. O cliente perde logo o acesso e o email continua ocupado. As contas de gestores e administradores são removidas pelo administrador.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Conta removida.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Conta removida com sucesso!', data: [] }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 */
router.delete('/me', [authMiddleware.checkToken, authMiddleware.checkUser, authMiddleware.checkRole('customer')], userController.deleteMe);


// as rotas com ':userId' ficam depois das '/me', para o '/me' não ser lido como um ID

/**
 * @openapi
 * /api/users/{userId}/role:
 *   patch:
 *     tags: [Autenticação]
 *     summary: Mudar o perfil de um utilizador (administrador)
 *     description: O administrador pode mudar o próprio perfil. Recusa se for o último administrador a deixar de o ser. O utilizador tem de iniciar sessão de novo para o token ter o perfil novo.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [role]
 *             properties:
 *               role: { type: string, enum: [customer, manager, admin] }
 *           example: { role: 'manager' }
 *     responses:
 *       200:
 *         description: Perfil alterado (ou já era esse).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 200 }
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: 'Perfil alterado com sucesso!' }
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *       400:
 *         description: O ID não é um UUID, ou o perfil está em falta ou não existe.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O perfil tem de ser um destes: customer, manager, admin.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/UserNotFound'
 *       409:
 *         description: O utilizador foi removido, ou é o último administrador.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Tem de existir pelo menos um administrador.' }
 */
router.patch('/:userId/role', [authMiddleware.checkToken, authMiddleware.checkUser, authMiddleware.checkRole('admin')], userController.updateUserRole);


/**
 * @openapi
 * /api/users/{userId}:
 *   delete:
 *     tags: [Autenticação]
 *     summary: Remover um utilizador (administrador)
 *     description: Soft delete. O utilizador perde logo o acesso e o email continua ocupado. O administrador pode remover-se a si próprio. Recusa se for o último administrador.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Utilizador removido.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Utilizador removido com sucesso!', data: [] }
 *       400:
 *         description: O ID não é um UUID.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O ID do utilizador não é válido.' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/UserNotFound'
 *       409:
 *         description: O utilizador já foi removido, ou é o último administrador.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Tem de existir pelo menos um administrador.' }
 */
router.delete('/:userId', [authMiddleware.checkToken, authMiddleware.checkUser, authMiddleware.checkRole('admin')], userController.deleteUser);


module.exports = router;
