/**
 * Gera a documentação OpenAPI do microsserviço ('public/swagger/swagger.json') a partir dos comentários '@openapi' das rotas.
 *
 * Correr com 'npm run api-docs' sempre que uma rota mudar.
 * Os caminhos são os do gateway, exceto as rotas '/internal' e '/health', que têm o endereço do próprio microsserviço.
 *
 * @updatedAt  11-12-2026
 */


const fs = require('fs');
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');


const definition = {
   openapi: '3.0.3',
   info: {
      title: 'Orbi - Autenticação e Utilizadores',
      version: '1.0.0',
      description: 'Registo, início de sessão, tokens JWT e dados dos utilizadores.'
   },
   servers: [
      { url: 'http://localhost:3000', description: 'API Gateway' }
   ],
   tags: [
      { name: 'Autenticação', description: 'Microsserviço de Autenticação e Utilizadores' },
      { name: 'Interno', description: 'Rotas usadas só dentro da rede privada (o gateway não as encaminha)' },
      { name: 'Saúde', description: 'Verificações de saúde do Kubernetes (só no serviço, não passam pelo gateway)' }
   ],
   components: {
      securitySchemes: {
         bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
      },
      schemas: {
         User: {
            type: 'object',
            properties: {
               id: { type: 'string', format: 'uuid', example: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c' },
               name: { type: 'string', example: 'Ana Martins' },
               email: { type: 'string', format: 'email', example: 'ana.martins@exemplo.pt' },
               role: { type: 'string', enum: ['customer', 'manager', 'admin'], example: 'customer' },
               isDeleted: { type: 'boolean', example: false },
               createdAt: { type: 'string', example: '2026-10-13 10:00:00' },
               updatedAt: { type: 'string', example: '2026-10-13 10:00:00' }
            }
         },
         FailureResponse: {
            type: 'object',
            properties: {
               status: { type: 'integer', example: 400 },
               success: { type: 'boolean', example: false },
               message: { type: 'string' }
            }
         }
      },
      responses: {
         Unauthorized: {
            description: 'O token não foi enviado, expirou ou é inválido, o utilizador foi removido, ou o perfil do token já não é o atual (verificado pelo gateway).',
            content: {
               'application/json': {
                  schema: { $ref: '#/components/schemas/FailureResponse' },
                  example: { status: 401, success: false, message: 'O token não foi enviado.' }
               }
            }
         },
         Forbidden: {
            description: 'O perfil do utilizador não pode usar esta rota.',
            content: {
               'application/json': {
                  schema: { $ref: '#/components/schemas/FailureResponse' },
                  example: { status: 403, success: false, message: 'Não tem permissão para esta operação.' }
               }
            }
         },
         UserNotFound: {
            description: 'O utilizador não existe.',
            content: {
               'application/json': {
                  schema: { $ref: '#/components/schemas/FailureResponse' },
                  example: { status: 404, success: false, message: 'O utilizador não existe.' }
               }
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
