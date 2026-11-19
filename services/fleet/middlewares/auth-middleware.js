/**
 * Contém os middlewares que verificam a autenticação antes da operação principal de uma rota.
 * O cliente envia o token no header do pedido: Authorization: Bearer <token>.
 * As rotas protegidas usam, por esta ordem: [checkToken, checkRole(...)] (ou [checkToken, checkVehicle] na telemetria).
 *
 * A Frota não tem utilizadores: só valida o token (assinatura, emissor e validade) e lê o perfil que vem nele.
 * Quem confirma que o utilizador ainda existe e não foi removido é o gateway.
 *
 * @updatedAt  24-10-2026
 */


const AuthService = require('../services/auth-service');
const { getKeyId, verifyAccessToken } = require('../utils/token-util');
const { sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Validar o token do pedido e guardar o utilizador ({ id, role }) em 'request.user'.
    * Para as bicicletas, o 'id' é o ID da bicicleta e o perfil é 'vehicle'.
    *
    * @param   Request   request   pedido HTTP (lê o header 'Authorization')
    * @param   Response  response  resposta HTTP
    * @param   Function  next      passa ao middleware seguinte ou à função principal da rota
    * @return  void
    */
   checkToken: async (request, response, next) => {
      const header = request.headers.authorization;

      if (!header || !header.startsWith('Bearer '))
         return sendFailureResponse(response, 401, 'O token não foi enviado.');

      const token = header.split(' ')[1];

      try {
         // a chave pública a usar depende da etiqueta ('kid') que vem no header do token
         const keyId = getKeyId(token);
         if (!keyId)
            return sendFailureResponse(response, 401, 'O token é inválido.');

         const publicKey = await AuthService.getPublicKey(keyId);
         if (!publicKey.value)
            return sendFailureResponse(response, 401, 'O token é inválido.');

         // confirma que o token foi assinado pela Autenticação e que ainda não expirou
         const decoded = verifyAccessToken(token, publicKey.value);
         request.user = {
            id: decoded.sub,
            role: decoded.role
         };

         next();
      } catch (exception) {
         // mensagem própria quando só expirou, para a aplicação saber que tem de iniciar sessão de novo
         if (exception.name === 'TokenExpiredError')
            return sendFailureResponse(response, 401, 'O token expirou.');

         if (exception.name === 'JsonWebTokenError' || exception.name === 'NotBeforeError')
            return sendFailureResponse(response, 401, 'O token é inválido.');

         // o resto são erros ao pedir as chaves à Autenticação (em baixo ou sem responder a tempo)
         console.error(exception);

         if (exception.name === 'TimeoutError')
            return sendFailureResponse(response, 504, 'O serviço de Autenticação demorou demasiado tempo a responder.');

         sendFailureResponse(response, 503, 'O serviço de Autenticação está indisponível.');
      }
   },


   /**
    * Criar um middleware que só deixa passar os utilizadores com um dos perfis indicados.
    * Usa-se depois do 'checkToken'. Ex: [checkToken, checkRole('manager')].
    *
    * @param   String  roles  perfis que podem usar a rota (ex: 'manager', 'admin', 'customer')
    * @return  Function: middleware (request, response, next)
    */
   checkRole: (...roles) => (request, response, next) => {
      if (!roles.includes(request.user.role))
         return sendFailureResponse(response, 403, 'Não tem permissão para esta operação.');

      next();
   },


   /**
    * Só deixa passar o token da própria bicicleta do endereço: perfil 'vehicle' e ID igual ao ':vehicleId'.
    * Assim, uma bicicleta não consegue enviar dados em nome de outra. Usa-se depois do 'checkToken'.
    *
    * @param   Request   request   pedido HTTP (params: vehicleId; usa 'request.user')
    * @param   Response  response  resposta HTTP
    * @param   Function  next      passa ao middleware seguinte ou à função principal da rota
    * @return  void
    */
   checkVehicle: (request, response, next) => {
      if (request.user.role !== 'vehicle' || request.user.id !== request.params.vehicleId)
         return sendFailureResponse(response, 403, 'Não tem permissão para esta operação.');

      next();
   }
};
