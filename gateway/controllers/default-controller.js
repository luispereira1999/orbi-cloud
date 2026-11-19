/**
 * Contém a função responsável pela rota padrão do gateway.
 *
 * Serve para confirmar que o gateway está online.
 *
 * @updatedAt  02-10-2026
 */


const { sendSuccessResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Confirmar que o gateway está online.
    * Não diz nada sobre os microsserviços: cada um tem a sua própria rota para isso.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   default: (request, response) => {
      sendSuccessResponse(response, 200, 'O gateway está online!', []);
   }
};
