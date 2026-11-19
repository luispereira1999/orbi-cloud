/**
 * Junta as quatro coleções Postman do Orbi numa só (all-postman-collection.json, na raiz), para importar de uma vez.
 * Cada coleção passa a ser uma pasta, pela ordem: gateway, Autenticação, Frota e testes de sistema.
 * As coleções originais não mudam: continuam a ser as que o Newman corre (npm run test:integration e test:system).
 *
 * Corre-se na raiz do projeto, depois de alterar uma das coleções:
 *    npm run postman:merge
 *
 * O que muda ao juntar:
 *    - o teste comum do formato da resposta passa a ser um só, com a exceção do gateway (swagger.json);
 *    - a autenticação da coleção da Autenticação (Bearer {{token}}) passa para a pasta dela;
 *    - as variáveis juntam-se (as que têm o mesmo nome e o mesmo valor ficam uma só);
 *    - a 'zoneName' dos testes de sistema passa a 'systemZoneName', porque a Frota usa o mesmo nome para outra coisa.
 * @updatedAt 2026-11-19
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const outputFile = path.join(rootDir, 'all-postman-collection.json');

const SOURCES = [
   { file: 'gateway/gateway-postman-collection.json', name: 'API Gateway' },
   { file: 'services/auth/auth-postman-collection.json', name: 'Autenticação e Utilizadores' },
   { file: 'services/fleet/fleet-postman-collection.json', name: 'Frota' },
   { file: 'tests/system-postman-collection.json', name: 'Testes de sistema', renameVariables: { zoneName: 'systemZoneName' } }
];

const DESCRIPTION = [
   'Todas as coleções de testes do Orbi numa só (uma pasta por componente), geradas por scripts/merge-postman-collections.js.',
   'Para testar localmente: (1) docker compose up -d; (2) npm run seed-demo (cria as zonas, as contas e as bicicletas de demonstração).',
   'Os pedidos passam pelo gateway em {{baseUrl}} (http://localhost:3000). Cada pasta pode correr-se à parte (Run), por qualquer ordem,',
   'exceto a dos testes de sistema, que precisa do vehicleToken (token da bicicleta, gerado depois de a bicicleta ser criada).',
   "Os testes de sistema correm sozinhos, com tudo preparado, com 'npm run test:system' na raiz do projeto (precisa de npm ci na raiz e em services/auth).",
   'Os tokens do login ficam guardados nas variáveis da coleção (token, adminToken, ...) quando o pedido corre.'
].join(' ');

const TEST_SCRIPT = [
   '// corre depois de todos os pedidos: todas as respostas têm o mesmo formato',
   '// (o ficheiro da documentação fica de fora)',
   "if (pm.request.url.getPath() !== '/api-docs/swagger.json') {",
   "   pm.test('Formato da resposta { status, success, message }', () => {",
   '      const body = pm.response.json();',
   '      pm.expect(body.status).to.eql(pm.response.code);',
   '      pm.expect(body.success).to.eql(pm.response.code < 400);',
   "      pm.expect(body.message).to.be.a('string');",
   '   });',
   '}'
];


/**
 * Ler uma coleção e trocar o nome das variáveis indicadas (no texto todo da coleção).
 * @param {object} source - O ficheiro e as variáveis a mudar de nome.
 * @return {object} A coleção.
 */
function readCollection(source) {
   let text = fs.readFileSync(path.join(rootDir, source.file), 'utf8');
   for (const [oldName, newName] of Object.entries(source.renameVariables || {})) {
      text = text.split(oldName).join(newName);
   }
   return JSON.parse(text);
}


/**
 * Juntar as variáveis das coleções. Se uma variável existir em duas coleções com valores diferentes, avisa e fica a primeira.
 * @param {object[]} collections - As coleções.
 * @return {object[]} As variáveis da coleção final.
 */
function mergeVariables(collections) {
   const variables = new Map();
   for (const collection of collections) {
      for (const variable of collection.variable || []) {
         const existing = variables.get(variable.key);
         if (!existing) {
            variables.set(variable.key, variable);
         } else if (String(existing.value) !== String(variable.value)) {
            console.warn(`Aviso: a variável '${variable.key}' tem valores diferentes (fica '${existing.value}', e não '${variable.value}').`);
         }
      }
   }
   return [...variables.values()];
}


/**
 * Criar a pasta que representa uma coleção.
 * @param {object} collection - A coleção original.
 * @param {string} name - O nome da pasta.
 * @return {object} A pasta, com os pedidos da coleção.
 */
function createFolder(collection, name) {
   const folder = { name, description: collection.info.description || '', item: collection.item };
   if (collection.auth) {
      folder.auth = collection.auth;
   }
   return folder;
}


/**
 * Gerar a coleção única e escrevê-la na raiz do projeto.
 */
function main() {
   const collections = SOURCES.map(readCollection);

   const variables = mergeVariables(collections);

   const merged = {
      info: {
         name: 'Orbi - Todas as coleções',
         description: DESCRIPTION,
         schema: collections[0].info.schema
      },
      event: [{ listen: 'test', script: { type: 'text/javascript', exec: TEST_SCRIPT } }],
      variable: variables,
      item: collections.map((collection, index) => createFolder(collection, SOURCES[index].name))
   };

   fs.writeFileSync(outputFile, JSON.stringify(merged, null, 2) + '\n');
   const requestCount = JSON.stringify(merged.item).split('"request":').length - 1;
   console.log(`${path.relative(rootDir, outputFile)} gerado: ${merged.item.length} pastas, ${requestCount} pedidos, ${merged.variable.length} variáveis.`);
}


main();
