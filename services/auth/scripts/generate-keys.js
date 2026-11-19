/**
 * Gera o par de chaves RSA usado para assinar (privada) e validar (pública) os tokens JWT.
 * Corre sozinho no arranque do Docker (antes das migrações), por isso basta 'docker compose up'.
 *
 * Fora do Docker: correr uma vez 'npm run generate-keys'.
 *
 * As chaves ficam em 'keys/' e nunca vão para o Git.
 * Se já existirem, não são substituídas (senão todos os tokens emitidos deixavam de ser válidos).
 *
 * @updatedAt  15-10-2026
 */


const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const keysFolder = path.join(__dirname, '..', 'keys');
const privateKeyPath = path.join(keysFolder, 'private.pem');
const publicKeyPath = path.join(keysFolder, 'public.pem');


if (fs.existsSync(privateKeyPath)) {
   console.log('As chaves já existem em keys/. Para gerar novas, apagar primeiro os ficheiros .pem.');
   process.exit(0);
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
   modulusLength: 2048,
   publicKeyEncoding: { type: 'spki', format: 'pem' },
   privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

fs.mkdirSync(keysFolder, { recursive: true });
fs.writeFileSync(privateKeyPath, privateKey);
fs.writeFileSync(publicKeyPath, publicKey);

console.log('Chaves geradas em keys/private.pem e keys/public.pem.');
