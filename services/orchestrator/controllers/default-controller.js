/**
 * Contém a função responsável pela rota padrão da API.
 *
 * Serve para confirmar que a API está online.
 * O Orquestrador não tem base de dados, por isso não há mais nada a verificar.
 *
 * @updatedAt  21-11-2026
 */


const { sendSuccessResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Confirmar que a API está online.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   default: (request, response) => {
      sendSuccessResponse(response, 200, 'A API está online!', []);
   }
};
