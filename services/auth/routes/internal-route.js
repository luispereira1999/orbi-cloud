/**
 * Contém as assinaturas das rotas internas ('/internal/*').
 * O gateway não as encaminha: só se usam dentro da rede privada, pelo gateway e pelos microsserviços.
 *
 * @updatedAt  15-10-2026
 */


const express = require('express');
const router = express.Router();

const internalController = require('../controllers/internal-controller');


/**
 * @openapi
 * /internal/jwks.json:
 *   servers:
 *     - url: http://localhost:3001
 *       description: Microsserviço de Autenticação (no Docker, http://auth:3001)
 *   get:
 *     tags: [Interno]
 *     summary: Chave pública (JWKS)
 *     description: Devolve a chave pública com que o gateway e os microsserviços validam os tokens. Só se usa dentro da rede privada (o gateway não a encaminha). Não exige token, porque a chave pública não é segredo. A resposta segue o formato JWKS, e não o formato das outras rotas.
 *     responses:
 *       200:
 *         description: Conjunto de chaves públicas.
 *         content:
 *           application/json:
 *             example: { keys: [{ kty: 'RSA', n: '0vx7agoebGcQSuu...', e: 'AQAB', kid: 'NjVBRjY5MDlCMUIw...', use: 'sig', alg: 'RS256' }] }
 */
router.get('/jwks.json', internalController.getPublicKeys);


module.exports = router;
