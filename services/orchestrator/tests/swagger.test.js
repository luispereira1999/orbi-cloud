/**
 * Testes unitários da documentação OpenAPI ('public/swagger/swagger.json').
 *
 * Confirmam que a documentação gerada com 'npm run api-docs' tem exatamente as rotas do Express.
 * Se falharem depois de mudar uma rota, falta o comentário '@openapi' ou correr outra vez o 'npm run api-docs'.
 *
 * @updatedAt  22-11-2026
 */


const swaggerDocument = require('../public/swagger/swagger.json');


// as rotas do Orquestrador carregam o cliente do Kubernetes, que aqui não é preciso
jest.mock('../services/kubernetes-service', () => ({}));


// cada ficheiro de rotas com o prefixo do 'app.js'
// (a rota de estado, 'GET /api', está documentada com o endereço do gateway: '/api/status/orchestrator')
const routers = [
   { prefix: '/api/status/orchestrator', router: require('../routes/default-route') },
   { prefix: '/health', router: require('../routes/health-route') },
   { prefix: '/api/orchestrator', router: require('../routes/orchestrator-route') }
];


/**
 * Obter as rotas do Express no formato da documentação (ex: 'get /health/live').
 *
 * @return  Array: lista de rotas, ordenada
 */
const getExpressRoutes = () => {
   const routes = [];

   for (const { prefix, router } of routers) {
      for (const layer of router.stack.filter(layer => layer.route)) {
         const path = (prefix + layer.route.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
         for (const method of Object.keys(layer.route.methods))
            routes.push(`${method} ${path}`);
      }
   }

   return routes.sort();
};


/**
 * Obter as rotas da documentação (ex: 'get /health/live').
 *
 * @return  Array: lista de rotas, ordenada
 */
const getDocumentedRoutes = () => {
   const methods = ['get', 'post', 'put', 'patch', 'delete'];

   return Object.entries(swaggerDocument.paths)
      .flatMap(([path, operations]) => Object.keys(operations).filter(key => methods.includes(key)).map(method => `${method} ${path}`))
      .sort();
};


describe('documentação OpenAPI', () => {
   test('tem todas as rotas do Express, e só essas', () => {
      expect(getDocumentedRoutes()).toEqual(getExpressRoutes());
   });

   test('tem as 5 rotas do Orquestrador', () => {
      expect(getDocumentedRoutes()).toHaveLength(5);
   });

   test('as rotas de saúde estão no grupo Saúde', () => {
      expect(swaggerDocument.paths['/health/live'].get.tags).toEqual(['Saúde']);
      expect(swaggerDocument.paths['/health/ready'].get.tags).toEqual(['Saúde']);
   });

   test('as rotas com token documentam o 401 e o 403 com os componentes partilhados', () => {
      for (const operations of Object.values(swaggerDocument.paths)) {
         for (const operation of Object.values(operations).filter(operation => operation.security)) {
            expect(operation.responses['401']).toEqual({ $ref: '#/components/responses/Unauthorized' });
            expect(operation.responses['403']).toEqual({ $ref: '#/components/responses/Forbidden' });
         }
      }
   });

   test('só a rota de estado e as de saúde são públicas', () => {
      const publicRoutes = Object.entries(swaggerDocument.paths)
         .filter(([, operations]) => Object.values(operations).some(operation => operation.responses && !operation.security))
         .map(([path]) => path)
         .sort();

      expect(publicRoutes).toEqual(['/api/status/orchestrator', '/health/live', '/health/ready']);
   });
});
