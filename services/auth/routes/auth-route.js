/**
 * Contém as assinaturas das rotas da API relacionadas com a autenticação.
 *
 * @updatedAt  28-10-2026
 */


const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth-controller');
const authMiddleware = require('../middlewares/auth-middleware');


/**
 * @openapi
 * /api/auth/signup:
 *   post:
 *     tags: [Autenticação]
 *     summary: Registar-se
 *     description: Cria uma conta de cliente e devolve o token. O perfil enviado no body é ignorado (um registo novo é sempre 'customer').
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name: { type: string, maxLength: 100 }
 *               email: { type: string, format: email, maxLength: 255 }
 *               password: { type: string, minLength: 6, maxLength: 50, description: 'Com pelo menos uma maiúscula, uma minúscula, um número e um caracter especial.' }
 *           example: { name: 'Ana Martins', email: 'ana.martins@exemplo.pt', password: 'Segredo1!' }
 *     responses:
 *       201:
 *         description: Utilizador registado.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 201 }
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: 'Utilizador registado com sucesso!' }
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *                 token: { type: string, example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...' }
 *       400:
 *         description: Campos em falta ou inválidos (as mensagens vêm separadas por ' | ').
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O nome não foi preenchido. | O email não é válido.' }
 *       409:
 *         description: Já existe um utilizador com este email (mesmo que tenha sido removido).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 409, success: false, message: 'Este email já está registado.' }
 */
router.post('/signup', authController.signup);


/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Autenticação]
 *     summary: Iniciar sessão
 *     description: Valida o email e a palavra-passe e devolve o utilizador e o token (válido durante 7 dias). Os utilizadores removidos não entram.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *           example: { email: 'ana.martins@exemplo.pt', password: 'Segredo1!' }
 *     responses:
 *       200:
 *         description: Sessão iniciada.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 200 }
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: 'Sessão iniciada com sucesso!' }
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *                 token: { type: string, example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...' }
 *       400:
 *         description: Campos em falta.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 400, success: false, message: 'O email não foi preenchido.' }
 *       401:
 *         description: Email inexistente, utilizador removido ou palavra-passe errada (a mesma mensagem nos três casos).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/FailureResponse' }
 *             example: { status: 401, success: false, message: 'Email ou palavra-passe incorretos.' }
 */
router.post('/login', authController.login);


/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     tags: [Autenticação]
 *     summary: Terminar sessão
 *     description: Confirma o fim da sessão. O servidor não guarda os tokens, por isso é a aplicação que apaga o seu (o token continua válido até expirar).
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sessão terminada.
 *         content:
 *           application/json:
 *             example: { status: 200, success: true, message: 'Sessão terminada com sucesso!', data: [] }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/logout', [authMiddleware.checkToken, authMiddleware.checkUser], authController.logout);


module.exports = router;
