/**
 * Contém as funções que criam os middlewares de encaminhamento dos pedidos para um microsserviço.
 *
 * O pedido é repetido ao microsserviço com o mesmo método, cabeçalhos e corpo,
 * e a resposta volta para o cliente tal como o microsserviço a enviou.
 *
 * @updatedAt  15-12-2026
 */


const { createProxyMiddleware } = require('http-proxy-middleware');
const { proxyTimeout, findService, isStatusRequest } = require('../config/routes-config');
const { sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Criar o middleware que encaminha para um microsserviço os pedidos que começam por um dos seus prefixos.
    * Os pedidos com outros caminhos passam ao middleware seguinte.
    *
    * @param   Object  service  microsserviço do mapa de encaminhamento ({ id, name, target, prefixes })
    * @return  Function: middleware
    */
   createServiceProxy: (service) => {
      return createProxyMiddleware({
         ...getCommonOptions(service),

         pathFilter: (path) => findService(path) === service
      });
   },


   /**
    * Criar o middleware que encaminha 'GET /api/status/<id>' para a rota de estado do microsserviço ('GET /api').
    * Todos os microsserviços têm a rota de estado no mesmo caminho ('/api'), que no gateway é a rota do próprio gateway,
    * por isso cada um tem aqui um caminho próprio. É uma rota pública.
    *
    * @param   Object  service  microsserviço do mapa de encaminhamento ({ id, name, target, prefixes })
    * @return  Function: middleware
    */
   createStatusProxy: (service) => {
      return createProxyMiddleware({
         ...getCommonOptions(service),

         pathFilter: (path, request) => isStatusRequest(service, request.method, path),

         // '/api/status/auth' chega ao microsserviço como '/api'
         pathRewrite: () => '/api'
      });
   },


   /**
    * Responder ao cliente quando não foi possível obter a resposta do microsserviço:
    * 504 se o microsserviço excedeu o tempo limite, 503 se estiver desligado.
    *
    * @param   Object    service   microsserviço do mapa de encaminhamento (usa o 'name' na mensagem)
    * @param   Error     error     erro do encaminhamento (ex: 'ECONNREFUSED')
    * @param   Request   request   pedido HTTP (usa 'request.isTimedOut', marcado no evento 'proxyReq')
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   handleProxyError: (service, error, request, response) => {
      console.error(`Erro ao encaminhar ${request.method} ${request.url} para o microsserviço de ${service.name}: ${error.code || error.message}`);

      // se a resposta já começou a ser enviada, já não é possível mudar o código nem o corpo
      if (response.headersSent)
         return response.end();

      if (request.isTimedOut)
         return sendFailureResponse(response, 504, `O serviço de ${service.name} demorou demasiado tempo a responder.`);

      sendFailureResponse(response, 503, `O serviço de ${service.name} está indisponível.`);
   }
};


/**
 * Obter as opções de encaminhamento comuns a todos os pedidos para um microsserviço.
 *
 * @param   Object  service  microsserviço do mapa de encaminhamento ({ id, name, target, prefixes })
 * @return  Object: opções do 'createProxyMiddleware' (sem o 'pathFilter')
 */
function getCommonOptions(service) {
   return {
      target: service.target,

      // acrescenta os cabeçalhos 'X-Forwarded-*', para o microsserviço saber o endereço de quem fez o pedido
      xfwd: true,

      // o tempo de espera do próprio microsserviço, se tiver um (ex: o Orquestrador)
      proxyTimeout: service.timeout ?? proxyTimeout,

      on: {
         // marca o pedido quando o microsserviço excede o tempo limite, para o distinguir de um microsserviço desligado
         proxyReq: (proxyRequest, request) => {
            proxyRequest.on('timeout', () => {
               request.isTimedOut = true;
            });
         },

         // corre quando não foi possível obter a resposta do microsserviço
         error: (error, request, response) => module.exports.handleProxyError(service, error, request, response)
      }
   };
}
