/**
 * Gera a documentação OpenAPI do microsserviço ('public/swagger/swagger.json') a partir dos comentários '@openapi' das rotas.
 *
 * Correr com 'npm run api-docs' sempre que uma rota mudar, e depois também no gateway.
 * Os caminhos são os do gateway (exceto as rotas '/health', que o Kubernetes chama diretamente no serviço).
 *
 * Os componentes repetidos noutros microsserviços (ex: 'FailureResponse') têm de ter exatamente o mesmo conteúdo,
 * senão o 'npm run api-docs' do gateway falha.
 *
 * @updatedAt  21-11-2026
 */


const fs = require('fs');
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');


const definition = {
   openapi: '3.0.3',
   info: {
      title: 'Orbi - Orquestrador',
      version: '1.0.0',
      description: 'Traduz instruções em texto para alterações ao cluster Kubernetes, com um modelo de linguagem, e valida-as com regras de segurança antes de as aplicar. Só para o administrador.'
   },
   servers: [
      { url: 'http://localhost:3000', description: 'API Gateway' }
   ],
   tags: [
      { name: 'Orquestrador', description: 'Microsserviço Orquestrador' },
      { name: 'Saúde', description: 'Verificações de saúde do Kubernetes (só no serviço, não passam pelo gateway)' }
   ],
   components: {
      securitySchemes: {
         bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
      },
      schemas: {
         FailureResponse: {
            type: 'object',
            properties: {
               status: { type: 'integer', example: 400 },
               success: { type: 'boolean', example: false },
               message: { type: 'string' }
            }
         }
      }
   }
};

const document = swaggerJsdoc({
   definition: definition,
   apis: [path.join(__dirname, '..', 'routes', '*.js')]
});

const outputPath = path.join(__dirname, '..', 'public', 'swagger', 'swagger.json');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(document, null, 3) + '\n');

console.log(`Documentação gerada em '${outputPath}' (${Object.keys(document.paths).length} caminhos).`);
