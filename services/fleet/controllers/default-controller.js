/**
 * Contém a função responsável pela rota padrão da API.
 *
 * Serve para confirmar que a API está online e que consegue ligar-se à base de dados.
 *
 * @updatedAt  18-10-2026
 */


const DefaultService = require('../services/default-service');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Confirmar que a API está online e ligada à base de dados.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   default: async (request, response) => {
      try {
         // verificar se a base de dados responde
         await DefaultService.checkConnection();

         sendSuccessResponse(response, 200, 'A API está online e ligada à base de dados!', []);
      } catch (exception) {
         // escreve o erro verdadeiro no terminal, para quem programa
         console.error(exception);
         sendFailureResponse(response, 503, 'A API está online, mas não consegue ligar-se à base de dados.');
      }
   }
};