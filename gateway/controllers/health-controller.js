/**
 * Contém as funções das verificações de saúde (probes) do Kubernetes.
 *
 * O Kubernetes chama-as diretamente na porta do container:
 *   - live:  se falhar, o Kubernetes reinicia o container;
 *   - ready: se falhar, o Kubernetes deixa de lhe enviar pedidos até voltar a responder.
 *
 * O gateway não tem base de dados, por isso as duas respondem sempre 200.
 * A 'ready' não verifica a Autenticação nem os outros microsserviços: se um deles falhar,
 * o Kubernetes não deve retirar a porta de entrada do sistema (o gateway já responde 503 nas rotas desse microsserviço).
 *
 * @updatedAt  11-12-2026
 */


const { sendSuccessResponse } = require('../utils/response-util');


module.exports = {
   /**
    * Confirmar que o processo está a correr.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   live: (request, response) => {
      sendSuccessResponse(response, 200, 'O serviço está a correr.', []);
   },


   /**
    * Confirmar que o gateway está pronto para receber pedidos.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   ready: (request, response) => {
      sendSuccessResponse(response, 200, 'O serviço está pronto para receber pedidos.', []);
   }
};
