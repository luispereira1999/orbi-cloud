/**
 * Contém as funções genéricas para enviar a resposta HTTP de volta ao cliente.
 *
 * As respostas do próprio gateway têm o mesmo formato das respostas dos microsserviços:
 *   sucesso: { status, success: true,  message, data }
 *   falha:   { status, success: false, message }
 *
 * @updatedAt  13-10-2026
 */


module.exports = {
   /**
    * Enviar uma resposta de falha.
    *
    * @param   Response  response  resposta HTTP
    * @param   Number    code      código HTTP (ex: 404)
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
    * @return  Response: a resposta enviada
    */
   sendSuccessResponse: (response, code, message, data) => {
      return response.status(code).json({
         status: code,
         success: true,
         message: message,
         data: data
      });
   }
};
