/**
 * Contém as funções responsáveis por controlar as interações com a API relacionadas com os utilizadores.
 *
 * @updatedAt  19-11-2026
 */


const bcrypt = require('bcryptjs');

const UserService = require('../services/user-service');
const Validator = require('../utils/validator-util');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Obter a lista de utilizadores, incluindo os removidos ordenada pelo nome.
    * Com '?email=' pesquisa pelo email: o administrador encontra todos e o gestor só os clientes.
    * Com '?ids=' (separados por vírgulas): o administrador e o gestor obtêm esses utilizadores, de qualquer perfil.
    *
    * @param   Request   request   pedido HTTP (query: email ou ids; usa 'request.user')
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getUsers: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'GET_USERS');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      try {
         let usersFound;

         if (request.query.ids !== undefined)
            usersFound = await UserService.selectAll_byUserIds(splitIds(request.query.ids));
         else {
            const email = String(request.query.email ?? '').trim().toLowerCase();

            // o gestor só pode pesquisar clientes
            const roleName = request.user.role === 'manager' ? 'customer' : null;

            usersFound = await UserService.selectAll_byEmail(email, roleName);
         }

         sendSuccessResponse(response, 200, 'Utilizadores obtidos com sucesso!', usersFound.value);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Mudar o perfil de um utilizador (só o administrador).
    * Recusa se for o último administrador a deixar de o ser.
    *
    * @param   Request   request   pedido HTTP (params: userId; corpo: { role })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   updateUserRole: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'UPDATE_USER_ROLE');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const userId = request.params.userId;
      const roleName = String(request.body.role);

      try {
         const userFound = await UserService.selectOne_byUserId(userId);
         if (!userFound.value)
            return sendFailureResponse(response, 404, 'O utilizador não existe.');

         if (userFound.value.isDeleted)
            return sendFailureResponse(response, 409, 'O utilizador foi removido.');

         // o perfil é o mesmo: não há nada a mudar
         if (userFound.value.role === roleName)
            return sendSuccessResponse(response, 200, 'Perfil alterado com sucesso!', [userFound.value]);

         const refusal = await checkCanLoseAccess(userFound.value);
         if (refusal)
            return sendFailureResponse(response, 409, refusal);

         await UserService.updateOne_role_byUserId(userId, roleName);

         // o token do utilizador continua com o perfil antigo até iniciar sessão de novo
         const userUpdated = await UserService.selectOne_byUserId(userId);

         sendSuccessResponse(response, 200, 'Perfil alterado com sucesso!', [userUpdated.value]);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Remover um utilizador (apenas o administrador pode fazê-lo; soft delete).
    * Recusa se for o último administrador.
    *
    * @param   Request   request   pedido HTTP (params: userId)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   deleteUser: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'DELETE_USER');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const userId = request.params.userId;

      try {
         const userFound = await UserService.selectOne_byUserId(userId);
         if (!userFound.value)
            return sendFailureResponse(response, 404, 'O utilizador não existe.');

         if (userFound.value.isDeleted)
            return sendFailureResponse(response, 409, 'O utilizador já foi removido.');

         const refusal = await checkCanLoseAccess(userFound.value);
         if (refusal)
            return sendFailureResponse(response, 409, refusal);

         // o utilizador perde logo o acesso, mesmo com o token ainda válido (ver o middleware 'checkUser')
         await UserService.deleteOne_byUserId(userId);

         sendSuccessResponse(response, 200, 'Utilizador removido com sucesso!', []);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Obter o utilizador autenticado, identificado pelo token de autenticação enviado no header do pedido.
    *
    * @param   Request   request   pedido HTTP (usa 'request.user', preenchido pelos middlewares de autenticação)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getMe: async (request, response) => {
      // o 'request.user' já é o utilizador atual, obtido da base de dados pelo middleware 'checkUser'
      sendSuccessResponse(response, 200, 'Utilizador obtido com sucesso!', [request.user]);
   },


   /**
    * Alterar o nome e o email do utilizador autenticado.
    *
    * @param   Request   request   pedido HTTP (corpo: { name, email }; usa 'request.user')
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   updateMe: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'UPDATE_ME');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      // os outros campos do body (ex: 'role' ou 'password') são ignorados
      const name = String(request.body.name).trim();
      const email = String(request.body.email).trim().toLowerCase();

      try {
         // verificar se o email já é de outro utilizador (incluindo os removidos)
         const userFound = await UserService.selectOne_byEmail(email);
         if (userFound.value && userFound.value.id !== request.user.id)
            return sendFailureResponse(response, 409, 'Este email já está registado.');

         await UserService.updateOne_byUserId(request.user.id, name, email);

         // obter o utilizador alterado
         // (não é preciso um token novo, porque o token não tem o nome nem o email)
         const userUpdated = await UserService.selectOne_byUserId(request.user.id);

         sendSuccessResponse(response, 200, 'Dados alterados com sucesso!', [userUpdated.value]);
      } catch (exception) {
         // dois pedidos com o mesmo email ao mesmo tempo passam os dois na verificação acima,
         // mas o segundo falha na restrição UNIQUE da coluna 'email'
         if (exception.code === 'ER_DUP_ENTRY')
            return sendFailureResponse(response, 409, 'Este email já está registado.');

         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Alterar a palavra-passe do utilizador autenticado, que tem de indicar a atual.
    *
    * @param   Request   request   pedido HTTP (corpo: { currentPassword, newPassword }; usa 'request.user')
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   updateMyPassword: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'UPDATE_MY_PASSWORD');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      const currentPassword = String(request.body.currentPassword);
      const newPassword = String(request.body.newPassword);

      try {
         // verificar se a palavra-passe atual está correta
         const hashStored = await UserService.selectOne_password_byUserId(request.user.id);
         const isCorrectPassword = hashStored.value && await bcrypt.compare(currentPassword, hashStored.value);
         if (!isCorrectPassword)
            return sendFailureResponse(response, 400, 'A palavra-passe atual está errada.');

         // encriptar a palavra-passe nova
         const hash = await bcrypt.hash(newPassword, 10);

         await UserService.updateOne_password_byUserId(request.user.id, hash);

         // o token continua válido: o servidor não guarda os tokens
         sendSuccessResponse(response, 200, 'Palavra-passe alterada com sucesso!', []);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Remover a conta do utilizador autenticado (só o cliente; soft delete).
    *
    * @param   Request   request   pedido HTTP (usa 'request.user')
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   deleteMe: async (request, response) => {
      try {
         // o utilizador perde logo o acesso, mesmo com o token ainda válido (ver o middleware 'checkUser')
         await UserService.deleteOne_byUserId(request.user.id);

         sendSuccessResponse(response, 200, 'Conta removida com sucesso!', []);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   }
};


/**
 * Validar os campos do pedido para uma operação.
 *
 * @param   Request  request    pedido HTTP
 * @param   String   operation  operação a validar ('GET_USERS', 'UPDATE_USER_ROLE', 'DELETE_USER', 'UPDATE_ME' ou 'UPDATE_MY_PASSWORD')
 * @return  Object: { value: true, message: [erros] } se houver campos inválidos, ou { value: false }
 */
function checkInvalidFields(request, operation) {
   let errors = [];

   // limites iguais aos das colunas da tabela 'users'
   const nameMaxCharacters = 100;
   const emailMaxCharacters = 255;

   // o bcrypt só usa os primeiros 72 bytes da palavra-passe, por isso o máximo fica abaixo disso
   const passwordMinCharacters = 6;
   const passwordMaxCharacters = 50;

   // máximo de IDs num pedido '?ids=': os IDs vão no endereço, e um endereço muito longo é recusado
   // (o Node só aceita cerca de 400 IDs)
   const idsMaxCount = 100;

   // perfis possíveis (tabela 'roles')
   const roleNames = ['customer', 'manager', 'admin'];

   switch (operation) {
      case 'GET_USERS':
         if (request.query?.email !== undefined && request.query?.ids !== undefined)
            errors.push('Só se pode pesquisar por email ou por ids, não pelos dois.');
         else if (request.query?.ids !== undefined) {
            const ids = splitIds(request.query.ids);

            if (ids.length === 0)
               errors.push('Os ids não foram preenchidos.');
            else if (ids.length > idsMaxCount)
               errors.push(`Só se podem pedir ${idsMaxCount} ids de cada vez.`);
            else if (!ids.every((id) => Validator.UUID_FORMAT(id)))
               errors.push('Os ids não são válidos.');
         }
         else if (request.query?.email !== undefined && !Validator.MAX_CHARACTERS_LIMIT(String(request.query.email).trim(), emailMaxCharacters))
            errors.push(`O email deve ter no máximo ${emailMaxCharacters} caracteres.`);
         break;

      case 'UPDATE_USER_ROLE':
         if (!Validator.UUID_FORMAT(request.params?.userId))
            errors.push('O ID do utilizador não é válido.');

         if (Validator.NULL_OR_EMPTY(request.body?.role))
            errors.push('O perfil não foi preenchido.');
         else if (!roleNames.includes(request.body.role))
            errors.push(`O perfil tem de ser um destes: ${roleNames.join(', ')}.`);
         break;

      case 'DELETE_USER':
         if (!Validator.UUID_FORMAT(request.params?.userId))
            errors.push('O ID do utilizador não é válido.');
         break;

      case 'UPDATE_ME':
         if (Validator.NULL_OR_EMPTY(request.body?.name) || Validator.NULL_OR_EMPTY(String(request.body.name).trim()))
            errors.push('O nome não foi preenchido.');
         else if (!Validator.MAX_CHARACTERS_LIMIT(String(request.body.name).trim(), nameMaxCharacters))
            errors.push(`O nome deve ter no máximo ${nameMaxCharacters} caracteres.`);

         if (Validator.NULL_OR_EMPTY(request.body?.email))
            errors.push('O email não foi preenchido.');
         else if (!Validator.EMAIL_FORMAT(String(request.body.email).trim()))
            errors.push('O email não é válido.');
         else if (!Validator.MAX_CHARACTERS_LIMIT(String(request.body.email).trim(), emailMaxCharacters))
            errors.push(`O email deve ter no máximo ${emailMaxCharacters} caracteres.`);
         break;

      case 'UPDATE_MY_PASSWORD':
         if (Validator.NULL_OR_EMPTY(request.body?.currentPassword))
            errors.push('A palavra-passe atual não foi preenchida.');

         if (Validator.NULL_OR_EMPTY(request.body?.newPassword))
            errors.push('A palavra-passe nova não foi preenchida.');
         else if (!Validator.MIN_CHARACTERS_LIMIT(request.body.newPassword, passwordMinCharacters))
            errors.push(`A palavra-passe nova deve ter no mínimo ${passwordMinCharacters} caracteres.`);
         else if (!Validator.MAX_CHARACTERS_LIMIT(request.body.newPassword, passwordMaxCharacters))
            errors.push(`A palavra-passe nova deve ter no máximo ${passwordMaxCharacters} caracteres.`);
         else if (!Validator.PASSWORD_FORMAT(request.body.newPassword))
            errors.push('A palavra-passe nova deve ter pelo menos uma letra maiúscula, uma letra minúscula, um caracter especial e um número.');
         break;

      default:
         break;
   }

   if (errors.length)
      return { 'value': true, 'message': errors };
   else
      return { 'value': false };
}


/**
 * Verificar se um utilizador pode perder o perfil atual ou ser removido.
 *
 * @param   User    user  utilizador a alterar ou remover
 * @return  String: o motivo da recusa, ou null se puder
 */
async function checkCanLoseAccess(user) {
   // tem de existir sempre pelo menos um administrador
   if (user.role === 'admin') {
      const adminsCount = await UserService.selectCount_byRole('admin');
      if (adminsCount.value <= 1)
         return 'Tem de existir pelo menos um administrador.';
   }

   return null;
}


/**
 * Separar os IDs de um '?ids=' (ex: 'id1,id2,id3'), sem espaços nem valores vazios.
 *
 * @param   String  ids  IDs separados por vírgulas
 * @return  Array<String>: lista de IDs
 */
function splitIds(ids) {
   return String(ids).split(',').map((id) => id.trim()).filter((id) => id !== '');
}
