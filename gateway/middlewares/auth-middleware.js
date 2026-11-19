/**
 * Contém o middleware que valida o token dos pedidos protegidos, antes de serem encaminhados para um microsserviço.
 * O cliente envia o token no header do pedido: Authorization: Bearer <token>.
 *
 * O gateway só verifica quem fez o pedido (o token e a conta).
 * O que cada perfil pode fazer é verificado em cada microsserviço.
 *
 * A exceção são os tokens das bicicletas (perfil 'vehicle'): só valem na rota da telemetria da própria bicicleta
 * ('POST /api/vehicles/:vehicleId/telemetry' com o mesmo ID no token), e não passam pela Autenticação,
 * porque a bicicleta não é um utilizador.
 *
 * @updatedAt  27-10-2026
 */


const AuthService = require('../services/auth-service');
const { findService, isPublicRoute, getTelemetryVehicleId } = require('../config/routes-config');
const { getKeyId, verifyAccessToken } = require('../utils/token-util');
const { sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Validar o token do pedido e confirmar na Autenticação que a conta existe, não foi removida e tem o perfil do token.
    * Os pedidos que não vão ser encaminhados (rota inexistente) e as rotas públicas passam sem token.
    *
    * @param   Request   request   pedido HTTP (lê o header 'Authorization')
    * @param   Response  response  resposta HTTP
    * @param   Function  next      passa ao middleware seguinte (o encaminhamento)
    * @return  void
    */
   checkToken: async (request, response, next) => {
      // uma rota inexistente continua a dar 404, mesmo sem token
      if (!findService(request.path) || isPublicRoute(request.method, request.path))
         return next();

      const header = request.headers.authorization;

      if (!header || !header.startsWith('Bearer '))
         return sendFailureResponse(response, 401, 'O token não foi enviado.');

      const token = header.split(' ')[1];

      try {
         const keyId = getKeyId(token);
         if (!keyId)
            return sendFailureResponse(response, 401, 'O token é inválido.');

         const publicKey = await AuthService.getPublicKey(keyId);
         if (!publicKey.value)
            return sendFailureResponse(response, 401, 'O token é inválido.');

         let decoded;
         try {
            // confirma que o token foi assinado pela Autenticação e que ainda não expirou
            decoded = verifyAccessToken(token, publicKey.value);
         } catch (error) {
            // mensagem própria quando só expirou, para a aplicação saber que tem de iniciar sessão de novo
            if (error.name === 'TokenExpiredError')
               return sendFailureResponse(response, 401, 'O token expirou.');

            return sendFailureResponse(response, 401, 'O token é inválido.');
         }

         // o token de uma bicicleta só vale na telemetria dessa bicicleta, e não há conta a verificar
         if (decoded.role === 'vehicle') {
            if (getTelemetryVehicleId(request.method, request.path) !== decoded.sub)
               return sendFailureResponse(response, 403, 'Não tem permissão para esta operação.');

            return next();
         }

         const userFound = await AuthService.getCurrentUser(header);

         // o token ainda pode ser válido depois de o utilizador ser removido ou de mudar de perfil:
         // os microsserviços leem o perfil do token, por isso a pessoa tem de iniciar sessão de novo
         if (!userFound.value || userFound.value.role !== decoded.role)
            return sendFailureResponse(response, 401, 'A sessão já não é válida.');

         next();
      } catch (exception) {
         console.error(`Erro ao validar o token na Autenticação: ${exception.message}`);

         if (exception.name === 'TimeoutError')
            return sendFailureResponse(response, 504, 'O serviço de Autenticação demorou demasiado tempo a responder.');

         sendFailureResponse(response, 503, 'O serviço de Autenticação está indisponível.');
      }
   }
};
