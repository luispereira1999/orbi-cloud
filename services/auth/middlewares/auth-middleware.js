/**
 * Contém os middlewares que verificam a autenticação antes da operação principal de uma rota.
 * O cliente envia o token no header do pedido: Authorization: Bearer <token>.
 * As rotas autenticadas usam os dois, por esta ordem: [checkToken, checkUser], e as rotas só de alguns perfis acrescentam o 'checkRole'.
 *
 * @updatedAt  14-10-2026
 */


const UserService = require('../services/user-service');
const { verifyAccessToken } = require('../utils/token-util');
const { sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Validar o token do pedido e guardar o utilizador ({ id, role }) em 'request.user'.
    * Só valida o token: não sabe se o utilizador foi removido depois de o token ser emitido (isso é o 'checkUser').
    *
    * @param   Request   request   pedido HTTP (lê o header 'Authorization')
    * @param   Response  response  resposta HTTP
    * @param   Function  next      passa ao middleware seguinte ou à função principal da rota
    * @return  void
    */
   checkToken: (request, response, next) => {
      const header = request.headers.authorization;

      if (!header || !header.startsWith('Bearer '))
         return sendFailureResponse(response, 401, 'O token não foi enviado.');

      try {
         const token = header.split(' ')[1];

         // confirma que o token foi assinado com a nossa chave e que ainda não expirou
         const decoded = verifyAccessToken(token);
         request.user = {
            id: decoded.sub,
            role: decoded.role
         };

         // passa deste middleware para o seguinte ou para a função principal de uma rota
         next();
      } catch (error) {
         // mensagem própria quando só expirou, para a aplicação saber que tem de renovar o token
         if (error.name === 'TokenExpiredError')
            return sendFailureResponse(response, 401, 'O token expirou.');

         return sendFailureResponse(response, 401, 'O token é inválido.');
      }
   },


   /**
    * Confirmar na base de dados que o utilizador do token ainda existe e não foi removido.
    * Substitui 'request.user' pelo utilizador atual (User), com o perfil que tem agora e não o do token.
    *
    * @param   Request   request   pedido HTTP (usa 'request.user.id', preenchido pelo 'checkToken')
    * @param   Response  response  resposta HTTP
    * @param   Function  next      passa ao middleware seguinte ou à função principal da rota
    * @return  void
    */
   checkUser: async (request, response, next) => {
      try {
         const userFound = await UserService.selectOne_byUserId(request.user.id);

         // o token ainda pode ser válido depois de o utilizador ser removido: nesse caso perde logo o acesso
         if (!userFound.value || userFound.value.isDeleted)
            return sendFailureResponse(response, 401, 'A sessão já não é válida.');

         request.user = userFound.value;

         next();
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Criar um middleware que só deixa passar os utilizadores com um dos perfis indicados.
    * Usa-se depois do 'checkUser', para ver o perfil atual e não o do token. Ex: [checkToken, checkUser, checkRole('admin')].
    *
    * @param   String  roles  perfis que podem usar a rota (ex: 'admin', 'manager')
    * @return  Function: middleware (request, response, next)
    */
   checkRole: (...roles) => (request, response, next) => {
      if (!roles.includes(request.user.role))
         return sendFailureResponse(response, 403, 'Não tem permissão para esta operação.');

      next();
   }
};
