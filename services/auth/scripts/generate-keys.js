/**
 * Gera o par de chaves RSA usado para assinar (privada) e validar (pública) os tokens JWT.
 * Corre sozinho no arranque do Docker (antes das migrações), por isso basta 'docker compose up'.
 *
 * Fora do Docker: correr uma vez 'npm run generate-keys'.
 *
 * A chave privada fica no caminho do JWT_PRIVATE_KEY_PATH (por omissão, 'keys/private.pem') e a pública ao lado,
 * em 'public.pem'. As chaves nunca vão para o Git.
 * Se a chave privada já existir, não é substituída (senão todos os tokens emitidos deixavam de ser válidos).
 * No Kubernetes, a chave vem de um Secret, por isso já existe e este script não faz nada.
 *
 * @updatedAt  19-11-2026
 */


// carregar as variáveis do ficheiro '.env' antes de tudo o resto (no Docker não existe, e vêm do 'docker-compose.yml')
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// o mesmo caminho que o serviço usa para ler a chave (ver 'utils/token-util.js')
const privateKeyPath = path.resolve(__dirname, '..', process.env.JWT_PRIVATE_KEY_PATH || 'keys/private.pem');
const keysFolder = path.dirname(privateKeyPath);
const publicKeyPath = path.join(keysFolder, 'public.pem');


if (fs.existsSync(privateKeyPath)) {
   console.log(`A chave privada já existe em '${privateKeyPath}'. Para gerar novas chaves, apagar primeiro os ficheiros .pem.`);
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

console.log(`Chaves geradas em '${privateKeyPath}' e '${publicKeyPath}'.`);
