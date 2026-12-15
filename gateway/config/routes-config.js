/**
 * Contém o mapa de encaminhamento do gateway: que prefixos pertencem a que microsserviço, e que rotas são públicas.
 *
 * Para ligar um microsserviço novo ao gateway, basta acrescentá-lo a esta lista e pôr o seu endereço no '.env'.
 *
 * @updatedAt  15-12-2026
 */


// tempo máximo (em milissegundos) que o gateway espera pela resposta de um microsserviço
const proxyTimeout = Number(process.env.PROXY_TIMEOUT_MS);

// cada microsserviço tem um nome curto (usado na rota de estado: '/api/status/<id>'), o nome (usado nas mensagens de erro),
// o endereço e os prefixos das suas rotas (e, se precisar de outro que não o 'PROXY_TIMEOUT_MS', o tempo máximo de espera).
// o caminho não é alterado: um pedido a '/api/auth/login' no gateway chega ao microsserviço como '/api/auth/login'
const services = [
   {
      id: 'auth',
      name: 'Autenticação',
      target: process.env.AUTH_SERVICE_URL,
      prefixes: ['/api/auth', '/api/users']
   },
   {
      id: 'fleet',
      name: 'Frota',
      target: process.env.FLEET_SERVICE_URL,
      prefixes: ['/api/vehicles', '/api/zones']
   }
];

// o Orquestrador é opcional: só existe no Kubernetes (sem o seu endereço, ex: no Docker Compose, não tem rota no gateway).
// tem um tempo de espera próprio, porque o modelo de linguagem pode demorar mais do que os outros microsserviços
if (process.env.ORCHESTRATOR_SERVICE_URL) {
   const timeout = Number(process.env.ORCHESTRATOR_TIMEOUT_MS);

   if (!Number.isInteger(timeout) || timeout <= 0)
      throw new Error('Falta no \'.env\' o tempo máximo de espera pelo Orquestrador, em milissegundos (ORCHESTRATOR_TIMEOUT_MS).');

   services.push({
      id: 'orchestrator',
      name: 'Orquestrador',
      target: process.env.ORCHESTRATOR_SERVICE_URL,
      prefixes: ['/api/orchestrator'],
      timeout: timeout
   });
}

// rotas encaminhadas para os microsserviços que não exigem token.
// as rotas do próprio gateway ('/api', '/api/status/<id>' e '/api-docs') também são públicas, mas não passam pela validação do token
const publicRoutes = [
   { method: 'POST', path: '/api/auth/signup' },
   { method: 'POST', path: '/api/auth/login' }
];

// sem um tempo máximo válido, o gateway não arranca (com um valor inválido, os pedidos falhavam todos)
if (!Number.isInteger(proxyTimeout) || proxyTimeout <= 0)
   throw new Error('Falta no \'.env\' o tempo máximo de espera pelos microsserviços, em milissegundos (PROXY_TIMEOUT_MS).');

// sem o endereço de um microsserviço, o gateway não arranca
for (const service of services) {
   if (!service.target)
      throw new Error(`Falta no '.env' o endereço do microsserviço de ${service.name}.`);
}


module.exports = {
   services,
   proxyTimeout,


   /**
    * Obter o microsserviço a que pertence um caminho, pelo prefixo.
    * O caminho tem de ser o prefixo ou estar dentro dele ('/api/auth' e '/api/auth/login', mas não '/api/authors').
    *
    * @param   String  path  caminho do pedido, sem a query string (ex: '/api/auth/login')
    * @return  Object: microsserviço do mapa de encaminhamento ({ id, name, target, prefixes }), ou null se nenhum tiver o prefixo
    */
   findService: (path) => {
      return services.find(service => service.prefixes.some(prefix => path === prefix || path.startsWith(prefix + '/'))) ?? null;
   },


   /**
    * Verificar se um pedido é o da rota de estado de um microsserviço ('GET /api/status/<id>').
    *
    * @param   Object  service  microsserviço do mapa de encaminhamento ({ id, name, target, prefixes })
    * @param   String  method   método HTTP do pedido (ex: 'GET')
    * @param   String  path     caminho do pedido, sem a query string
    * @return  Boolean: true se for a rota de estado desse microsserviço
    */
   isStatusRequest: (service, method, path) => {
      return method === 'GET' && path === `/api/status/${service.id}`;
   },


   /**
    * Verificar se um pedido encaminhado para um microsserviço pode ser feito sem token (ex: o login).
    *
    * @param   String  method  método HTTP do pedido (ex: 'POST')
    * @param   String  path    caminho do pedido, sem a query string
    * @return  Boolean: true se a rota for pública
    */
   isPublicRoute: (method, path) => {
      return publicRoutes.some(route => route.method === method && route.path === path);
   },


   /**
    * Obter o ID da bicicleta de um pedido à rota da telemetria ('POST /api/vehicles/:vehicleId/telemetry'),
    * a única rota onde o gateway aceita o token de uma bicicleta.
    *
    * @param   String  method  método HTTP do pedido (ex: 'POST')
    * @param   String  path    caminho do pedido, sem a query string
    * @return  String: o ID da bicicleta no caminho, ou null se o pedido não for à rota da telemetria
    */
   getTelemetryVehicleId: (method, path) => {
      const match = method === 'POST' ? path.match(/^\/api\/vehicles\/([^/]+)\/telemetry$/) : null;
      return match ? match[1] : null;
   }
};
