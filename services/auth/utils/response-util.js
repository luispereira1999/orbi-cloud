/**
 * Contém as funções genéricas para enviar a resposta HTTP de volta ao cliente.
 *
 * Todas as respostas da API têm o mesmo formato:
 *   sucesso: { status, success: true,  message, data, token? }
 *   falha:   { status, success: false, message }
 *
 * @updatedAt  13-10-2026
 */


module.exports = {
   /**
    * Enviar uma resposta de falha.
    *
    * @param   Response  response  resposta HTTP
    * @param   Number    code      código HTTP (ex: 400)
    * @param   String    message   mensagem para o cliente
    * @return  Response: a resposta enviada
    */
   sendFailureResponse: (response, code, message) => {
      return response.status(code).json({
         status: code,
         success: false,
         message: message
      });
   },


   /**
    * Enviar uma resposta de sucesso.
    *
    * @param   Response  response  resposta HTTP
    * @param   Number    code      código HTTP (ex: 200)
    * @param   String    message   mensagem para o cliente
    * @param   Array     data      dados a devolver (lista vazia se não houver)
    * @param   String    token     token JWT (opcional, só no registo e no login)
    * @return  Response: a resposta enviada
    */
   sendSuccessResponse: (response, code, message, data, token) => {
      return response.status(code).json({
         status: code,
         success: true,
         message: message,
         data: data,
         token: token
      });
   }
};
