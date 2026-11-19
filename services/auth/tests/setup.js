/**
 * Prepara o ambiente dos testes unitários: corre antes de cada ficheiro de teste.
 *
 * Gera um par de chaves só para os testes (as chaves verdadeiras, em 'keys/', não são usadas)
 * e define as variáveis que o '.env' teria.
 *
 * @updatedAt  14-10-2026
 */


const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');


const { privateKey } = crypto.generateKeyPairSync('rsa', {
   modulusLength: 2048,
   privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
   publicKeyEncoding: { type: 'spki', format: 'pem' }
});

const privateKeyPath = path.join(os.tmpdir(), `orbi-auth-test-${process.pid}.pem`);
fs.writeFileSync(privateKeyPath, privateKey);

process.env.JWT_PRIVATE_KEY_PATH = privateKeyPath;
process.env.JWT_ISSUER = 'orbi-auth';
process.env.JWT_EXPIRES_IN = '7d';

// apagar a chave no fim de cada ficheiro de teste
afterAll(() => fs.rmSync(privateKeyPath, { force: true }));
