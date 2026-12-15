/**
 * Prepara o ambiente dos testes unitários: corre antes de cada ficheiro de teste.
 *
 * Define as variáveis que o '.env' teria (os testes não usam o '.env' verdadeiro nem a rede).
 *
 * @updatedAt  07-12-2026
 */


process.env.JWT_ISSUER = 'orbi-auth';
process.env.JWKS_URL = 'http://auth.test/internal/jwks.json';
process.env.AUTH_TIMEOUT_MS = '1000';
process.env.MAX_REPLICAS = '5';
process.env.MAX_CPU = '1';
process.env.MAX_MEMORY = '1Gi';
process.env.LIMIT_RANGE_MIN_CPU = '2';
process.env.LIMIT_RANGE_MIN_MEMORY = '4Gi';
process.env.KUBERNETES_NAMESPACE = 'orbi';
process.env.OLLAMA_URL = 'http://ollama.test:11434';
process.env.OLLAMA_MODEL = 'modelo-de-teste';
process.env.OLLAMA_TIMEOUT_MS = '1000';
