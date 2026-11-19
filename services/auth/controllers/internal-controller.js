/**
 * Contém as funções responsáveis pelas rotas internas ('/internal/*'), usadas só dentro da rede privada.
 *
 * @updatedAt  13-10-2026
 */


const { getPublicKeys } = require('../utils/token-util');


module.exports = {
   /**
    * Obter as chaves públicas com que o gateway e os microsserviços validem os tokens.
    * A resposta segue o formato JWKS ({ keys: [...] }) e não o formato habitual da API, para poder ser lida por qualquer biblioteca de JWT.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   getPublicKeys: (request, response) => {
      response.status(200).json(getPublicKeys());
   }
};
