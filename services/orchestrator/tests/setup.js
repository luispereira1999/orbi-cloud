/**
 * Prepara o ambiente dos testes unitários: corre antes de cada ficheiro de teste.
 *
 * Define as variáveis que o '.env' teria (os testes não usam o '.env' verdadeiro nem a rede).
 *
 * @updatedAt  21-11-2026
 */


process.env.JWT_ISSUER = 'orbi-auth';
process.env.JWKS_URL = 'http://auth.test/internal/jwks.json';
process.env.AUTH_TIMEOUT_MS = '1000';
process.env.MAX_REPLICAS = '5';
process.env.KUBERNETES_NAMESPACE = 'orbi';
