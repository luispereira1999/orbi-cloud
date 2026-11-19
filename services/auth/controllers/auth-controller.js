/**
 * Contém as funções responsáveis por controlar as interações com a API relacionadas com a autenticação.
 *
 * @updatedAt  14-10-2026
 */


const bcrypt = require('bcryptjs');

const UserService = require('../services/user-service');
const Validator = require('../utils/validator-util');
const { generateAccessToken } = require('../utils/token-util');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Registar um utilizador novo (sempre com o perfil 'customer') e devolver o token.
    *
    * @param   Request   request   pedido HTTP (corpo: { name, email, password })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   signup: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'SIGNUP');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      // o tipo de perfil não é lido do pedido: um registo novo fica sempre 'customer'
      const name = String(request.body.name).trim();
      const email = String(request.body.email).trim().toLowerCase();
      const password = String(request.body.password);

      try {
         // verificar se já existe um utilizador com o mesmo email (incluindo os removidos)
         const userFound = await UserService.selectOne_byEmail(email);
         if (userFound.value)
            return sendFailureResponse(response, 409, 'Este email já está registado.');

         // encriptar palavra-passe (nunca se guarda a palavra-passe original)
         const hash = await bcrypt.hash(password, 10);

         // inserir utilizador na base de dados
         const userInsertedId = await UserService.insertOne(name, email, hash);

         // obter o utilizador inserido
         const userInserted = await UserService.selectOne_byUserId(userInsertedId.value);

         // gerar token
         const token = generateAccessToken(userInserted.value);

         sendSuccessResponse(response, 201, 'Utilizador registado com sucesso!', [userInserted.value], token);
      } catch (exception) {
         // dois registos com o mesmo email ao mesmo tempo passam os dois na verificação acima,
         // mas o segundo falha na restrição UNIQUE da coluna 'email'
         if (exception.code === 'ER_DUP_ENTRY')
            return sendFailureResponse(response, 409, 'Este email já está registado.');

         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Iniciar a sessão de um utilizador e devolver o token.
    *
    * @param   Request   request   pedido HTTP (corpo: { email, password })
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   login: async (request, response) => {
      const invalidFields = checkInvalidFields(request, 'LOGIN');
      if (invalidFields.value)
         return sendFailureResponse(response, 400, invalidFields.message.join(' | '));

      // o email é guardado sempre em minúsculas e sem espaços à volta
      const email = String(request.body.email).trim().toLowerCase();
      const password = String(request.body.password);

      try {
         // obter o hash da palavra-passe guardado na base de dados (os utilizadores removidos não são encontrados)
         const hashStored = await UserService.selectOne_password_byEmail(email);

         // verificar se a palavra-passe está correta
         // (a mesma mensagem para "não existe", "foi removido" e "palavra-passe errada", para não revelar que emails estão registados)
         const isCorrectPassword = hashStored.value && await bcrypt.compare(password, hashStored.value);
         if (!isCorrectPassword)
            return sendFailureResponse(response, 401, 'Email ou palavra-passe incorretos.');

         // obter o utilizador autenticado
         const userLogged = await UserService.selectOne_byEmail(email);

         // gerar token
         const token = generateAccessToken(userLogged.value);

         sendSuccessResponse(response, 200, 'Sessão iniciada com sucesso!', [userLogged.value], token);
      } catch (exception) {
         console.error(exception);
         sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
      }
   },


   /**
    * Terminar a sessão do utilizador autenticado.
    * O servidor não guarda os tokens: é a aplicação que apaga o seu, e o token continua válido até expirar.
    *
    * @param   Request   request   pedido HTTP (com o token, validado pelo middleware de autenticação)
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   logout: async (request, response) => {
      sendSuccessResponse(response, 200, 'Sessão terminada com sucesso!', []);
   }
};


/**
 * Validar os campos do pedido para uma operação.
 *
 * @param   Request  request    pedido HTTP
 * @param   String   operation  operação a validar ('SIGNUP' ou 'LOGIN')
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

   switch (operation) {
      case 'SIGNUP':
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

         if (Validator.NULL_OR_EMPTY(request.body?.password))
            errors.push('A palavra-passe não foi preenchida.');
         else if (!Validator.MIN_CHARACTERS_LIMIT(request.body.password, passwordMinCharacters))
            errors.push(`A palavra-passe deve ter no mínimo ${passwordMinCharacters} caracteres.`);
         else if (!Validator.MAX_CHARACTERS_LIMIT(request.body.password, passwordMaxCharacters))
            errors.push(`A palavra-passe deve ter no máximo ${passwordMaxCharacters} caracteres.`);
         else if (!Validator.PASSWORD_FORMAT(request.body.password))
            errors.push('A palavra-passe deve ter pelo menos uma letra maiúscula, uma letra minúscula, um caracter especial e um número.');
         break;

      case 'LOGIN':
         if (Validator.NULL_OR_EMPTY(request.body?.email))
            errors.push('O email não foi preenchido.');

         if (Validator.NULL_OR_EMPTY(request.body?.password))
            errors.push('A palavra-passe não foi preenchida.');
         break;

      default:
         break;
   }

   if (errors.length)
      return { 'value': true, 'message': errors };
   else
      return { 'value': false };
}
