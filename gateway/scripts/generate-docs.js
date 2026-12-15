/**
 * Gera a documentação OpenAPI do sistema todo ('public/swagger/swagger.json'), para ver em '/api-docs' e importar no Postman.
 *
 * Junta as rotas do gateway com o 'public/swagger/swagger.json' de cada microsserviço em 'services/'.
 * Correr com 'npm run api-docs' depois de gerar a documentação dos microsserviços.
 *
 * @updatedAt  11-12-2026
 */


const fs = require('fs');
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');


const servicesPath = path.join(__dirname, '..', '..', 'services');
const outputPath = path.join(__dirname, '..', 'public', 'swagger', 'swagger.json');

// documentação das rotas do próprio gateway
const document = swaggerJsdoc({
   definition: {
      openapi: '3.0.3',
      info: {
         title: 'Orbi',
         version: '1.0.0',
         description: 'API de todo o sistema Orbi, através do API Gateway. As rotas protegidas exigem o token devolvido pelo login ou pelo registo.\n\n' +
            'Antes de encaminhar um pedido protegido, o gateway valida o token e confirma na Autenticação que a conta existe, não foi removida ' +
            'e tem o mesmo perfil do token. Se o perfil tiver mudado, responde 401 «A sessão já não é válida.» e é preciso iniciar sessão de novo. ' +
            'Se a Autenticação ou o microsserviço da rota não responderem, o gateway responde 503 ou 504.'
      },
      servers: [
         { url: 'http://localhost:3000', description: 'API Gateway' }
      ],
      tags: [
         { name: 'Gateway' },
         { name: 'Saúde', description: 'Verificações de saúde do Kubernetes (as do gateway; as dos microsserviços não passam pelo gateway)' }
      ],
      components: {
         securitySchemes: {},
         schemas: {},
         responses: {
            ServiceUnavailable: {
               description: 'O microsserviço da rota (ou a Autenticação, ao validar o token) está indisponível.',
               content: {
                  'application/json': {
                     example: { status: 503, success: false, message: 'O serviço de Autenticação está indisponível.' }
                  }
               }
            },
            GatewayTimeout: {
               description: 'O microsserviço da rota (ou a Autenticação, ao validar o token) não respondeu dentro do tempo limite.',
               content: {
                  'application/json': {
                     example: { status: 504, success: false, message: 'O serviço de Autenticação demorou demasiado tempo a responder.' }
                  }
               }
            }
         }
      }
   },
   apis: [path.join(__dirname, '..', 'routes', '*.js')]
});

// juntar a documentação de cada microsserviço que já a tenha gerado
for (const folder of fs.readdirSync(servicesPath).sort()) {
   const servicePath = path.join(servicesPath, folder, 'public', 'swagger', 'swagger.json');
   if (!fs.existsSync(servicePath))
      continue;

   const service = JSON.parse(fs.readFileSync(servicePath, 'utf8'));

   // as rotas '/internal' e '/health' ficam de fora, porque o gateway não as encaminha
   const paths = Object.entries(service.paths).filter(([route]) => !route.startsWith('/internal/') && !route.startsWith('/health/'));
   Object.assign(document.paths, Object.fromEntries(paths));

   // todas as rotas encaminhadas podem receber os erros do próprio gateway (se a rota ainda não tiver esse código)
   for (const [, operations] of paths) {
      for (const operation of Object.values(operations)) {
         operation.responses['503'] ??= { $ref: '#/components/responses/ServiceUnavailable' };
         operation.responses['504'] ??= { $ref: '#/components/responses/GatewayTimeout' };
      }
   }

   // só os grupos (tags) que têm rotas incluídas
   const usedTags = paths.flatMap(([, operations]) => Object.values(operations).flatMap(operation => operation.tags ?? []));
   for (const tag of service.tags ?? [])
      if (usedTags.includes(tag.name) && !document.tags.some(existing => existing.name === tag.name))
         document.tags.push(tag);

   // os nomes dos componentes (ex: 'User') têm de ser únicos no sistema todo
   for (const type of ['securitySchemes', 'schemas', 'responses']) {
      for (const [name, value] of Object.entries(service.components?.[type] ?? {})) {
         const existing = document.components[type][name];
         if (existing && JSON.stringify(existing) !== JSON.stringify(value))
            throw new Error(`O componente '${name}' de '${folder}' é diferente de outro com o mesmo nome. Mudar o nome num dos microsserviços.`);

         document.components[type][name] = value;
      }
   }

   console.log(`Incluído: ${folder} (${paths.length} caminhos).`);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(document, null, 3) + '\n');

console.log(`Documentação gerada em '${outputPath}' (${Object.keys(document.paths).length} caminhos).`);
