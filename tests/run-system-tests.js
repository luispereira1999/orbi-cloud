/**
 * Corre os testes de sistema do Orbi ('tests/system-postman-collection.json') com o Newman, contra o sistema ligado ('docker compose up -d').
 *
 * Corre em duas partes, porque o Postman sozinho não consegue gerar o token da bicicleta, que só existe depois de o gestor
 * a criar: a 1.ª parte (estado, contas, zona e bicicleta) termina aí, o script 'generate-vehicle-token' da Autenticação
 * gera o token (com a chave privada de 'services/auth/keys'), e a 2.ª parte (telemetria, mapa, intervenção e limpeza)
 * começa com as variáveis da 1.ª e o token.
 *
 * No fim escreve um resumo em 'tests/results/system-tests.json' (pedido, código, tempo e verificações), sem tokens.
 *
 * Uso: 'npm run test:system' na raiz do projeto (depois de 'npm ci' na raiz e em 'services/auth').
 *
 * Por defeito usa o Docker Compose local (http://localhost:3000, o administrador do 'docker-compose.yml' e a chave privada
 * de 'services/auth/keys'). Noutro local (ex: o Minikube), muda-se com as variáveis de ambiente BASE_URL, ADMIN_EMAIL,
 * ADMIN_PASSWORD e JWT_PRIVATE_KEY_PATH.
 *
 * @updatedAt  19-11-2026
 */


const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const newman = require('newman');


const root = path.resolve(__dirname, '..');
const authFolder = path.join(root, 'services', 'auth');
const resultsFile = path.join(__dirname, 'results', 'system-tests.json');


if (!fs.existsSync(path.join(authFolder, 'node_modules'))) {
   console.error("Falta instalar os pacotes da Autenticação (para gerar o token da bicicleta): correr 'npm ci' em 'services/auth'.");
   process.exit(1);
}


const collection = require('./system-postman-collection.json');

// valores das variáveis de ambiente que substituem os da coleção (os que não estiverem definidos ficam com os da coleção)
const environmentValues = Object.fromEntries(Object.entries({
   baseUrl: process.env.BASE_URL?.replace(/\/$/, ''),
   adminEmail: process.env.ADMIN_EMAIL,
   adminPassword: process.env.ADMIN_PASSWORD
}).filter(([, value]) => value));

// 1.ª parte: estado dos serviços, contas, zona e bicicleta
runPart(collection.item.slice(0, 2).map((folder) => folder.name), environmentValues, (firstSummary, variables) => {
   if (!variables.vehicleId) {
      console.error('A bicicleta não foi criada: não é possível continuar o percurso.');
      finish([firstSummary]);
   }

   // a bicicleta já existe: gerar o token com que o equipamento envia a telemetria
   variables.vehicleToken = generateVehicleToken(variables.vehicleId);

   // 2.ª parte: telemetria, mapa, intervenção e limpeza, com as variáveis da 1.ª parte
   runPart(collection.item.slice(2).map((folder) => folder.name), variables, (secondSummary) => finish([firstSummary, secondSummary]));
});


/**
 * Correr umas pastas da coleção com o Newman, com valores iniciais para as variáveis da coleção.
 * As variáveis que os pedidos guardam ('pm.collectionVariables.set') ficam só dentro da execução,
 * por isso guarda-se o valor depois de cada script, para as passar à parte seguinte.
 *
 * @param   Array     folders    nomes das pastas a correr
 * @param   Object    values     valores iniciais das variáveis (ex: { vehicleToken: '...' })
 * @param   Function  callback   recebe o resumo do Newman e as variáveis no fim da execução
 * @return  void
 */
function runPart(folders, values, callback) {
   // cópia da coleção com os valores iniciais das variáveis
   const partCollection = JSON.parse(JSON.stringify(collection));
   partCollection.variable = partCollection.variable.map((variable) => (variable.key in values ? { ...variable, value: String(values[variable.key]) } : variable));

   let variables = Object.fromEntries(partCollection.variable.map((variable) => [variable.key, variable.value]));

   newman.run({ collection: partCollection, folder: folders, reporters: ['cli'] }, (error, summary) => {
      if (error) {
         console.error(`Não foi possível correr os testes: ${error.message}`);
         process.exit(1);
      }

      callback(summary, variables);
   }).on('script', (error, args) => {
      if (args.execution?.collectionVariables)
         variables = { ...variables, ...args.execution.collectionVariables.toObject() };
   });
}


/**
 * Gerar o token de uma bicicleta com o script da Autenticação (com a chave privada de 'services/auth/keys').
 *
 * @param   String  vehicleId  ID (UUID) da bicicleta
 * @return  String: o token, ou texto vazio se não foi possível gerá-lo (a telemetria falha e o teste mostra-o)
 */
function generateVehicleToken(vehicleId) {
   try {
      return execFileSync(process.execPath, ['scripts/generate-vehicle-token.js', vehicleId], {
         cwd: authFolder,
         // valores do Docker, se o '.env' da Autenticação não existir (o dotenv não substitui os que já estão definidos)
         env: { ...process.env, JWT_PRIVATE_KEY_PATH: process.env.JWT_PRIVATE_KEY_PATH || 'keys/private.pem', JWT_ISSUER: process.env.JWT_ISSUER || 'orbi-auth' },
         encoding: 'utf8'
      }).trim();
   } catch (exception) {
      console.error(`Não foi possível gerar o token da bicicleta: ${exception.message}`);
      return '';
   }
}


/**
 * Guardar o resumo das execuções e terminar, com o código 1 se alguma verificação falhou.
 *
 * @param   Array  summaries  resumos do Newman (um por parte)
 * @return  void
 */
function finish(summaries) {
   writeResults(summaries);

   const failed = summaries.some((summary) => summary.run.failures.length > 0 || summary.run.error);
   console.log(`
Resumo guardado em '${path.relative(root, resultsFile)}'.`);
   process.exit(failed ? 1 : 0);
}


/**
 * Escrever o resumo dos resultados num ficheiro, para o relatório: cada pedido com o código, o tempo e as verificações.
 * Não guarda os corpos nem os cabeçalhos (têm tokens).
 *
 * @param   Array  summaries  resumos do Newman (um por parte)
 * @return  void
 */
function writeResults(summaries) {
   const executions = summaries.flatMap((summary) => summary.run.executions).map((execution) => ({
      request: execution.item.name,
      method: execution.request.method,
      // o endereço sem a query string
      url: execution.request.url.getPath(),
      status: execution.response?.code ?? null,
      responseTime: execution.response?.responseTime ?? null,
      assertions: (execution.assertions || []).map((assertion) => ({ name: assertion.assertion, passed: !assertion.error }))
   }));

   const total = (key, field) => summaries.reduce((sum, summary) => sum + summary.run.stats[key][field], 0);
   const results = {
      collection: collection.info.name,
      date: new Date().toISOString(),
      requests: { total: total('requests', 'total'), failed: total('requests', 'failed') },
      assertions: { total: total('assertions', 'total'), failed: total('assertions', 'failed') },
      durationMs: summaries.reduce((sum, summary) => sum + (summary.run.timings.completed - summary.run.timings.started), 0),
      executions: executions
   };

   fs.mkdirSync(path.dirname(resultsFile), { recursive: true });
   fs.writeFileSync(resultsFile, JSON.stringify(results, null, 3) + '\n');
}
