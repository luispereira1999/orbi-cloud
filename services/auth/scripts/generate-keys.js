/**
 * Gera o par de chaves RSA usado para assinar (privada) e validar (pública) os tokens JWT.
 * Corre sozinho no arranque do Docker (antes das migrações), por isso basta 'docker compose up'.
 *
 * Fora do Docker: correr uma vez 'npm run generate-keys'.
 *
 * A chave privada fica no caminho do JWT_PRIVATE_KEY_PATH (por omissão, 'keys/private.pem') e a pública ao lado,
 * em 'public.pem'. As chaves nunca vão para o Git.
 * Se a chave privada já existir, não é substituída (senão todos os tokens emitidos deixavam de ser válidos).
 *
 * No Kubernetes, a chave vem de um Secret (montado como ficheiro no caminho do JWT_PRIVATE_KEY_PATH), por isso já existe
 * e este script não faz nada. Se faltar, o container não arranca: cada réplica gerava a sua própria chave,
 * e os tokens assinados por uma réplica eram recusados pelas outras.
 *
 * @updatedAt  11-12-2026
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

// o Kubernetes define esta variável em todos os containers: lá, a chave tem de vir do Secret e nunca é gerada aqui
if (process.env.KUBERNETES_SERVICE_HOST) {
   console.error(`A chave privada não existe em '${privateKeyPath}'. No Kubernetes, tem de vir do Secret (ver o JWT_PRIVATE_KEY_PATH e o volume do Secret no Chart).`);
   process.exit(1);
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
