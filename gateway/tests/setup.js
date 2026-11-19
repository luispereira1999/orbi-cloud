/**
 * Prepara o ambiente dos testes unitários: corre antes de cada ficheiro de teste.
 * Define as variáveis que o '.env' teria (os endereços não são usados, porque os testes não fazem pedidos de rede).
 *
 * @updatedAt  24-10-2026
 */


process.env.AUTH_SERVICE_URL = 'http://auth.test:3001';
process.env.FLEET_SERVICE_URL = 'http://fleet.test:3002';
process.env.JWKS_URL = 'http://auth.test:3001/internal/jwks.json';
process.env.JWT_ISSUER = 'orbi-auth';
process.env.PROXY_TIMEOUT_MS = '10000';
