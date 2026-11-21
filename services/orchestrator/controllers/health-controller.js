/**
 * Contém as funções das verificações de saúde (probes) do Kubernetes.
 *
 * O Kubernetes chama-as diretamente na porta do container, sem passar pelo gateway:
 *   - live:  se falhar, o Kubernetes reinicia o container;
 *   - ready: se falhar, o Kubernetes deixa de lhe enviar pedidos até voltar a responder.
 *
 * O Orquestrador não tem base de dados, por isso as duas respondem sempre 200.
 * Se o Ollama estiver em baixo, o serviço continua pronto: só o pedido ao modelo é que falha, com um erro claro.
 *
 * @updatedAt  21-11-2026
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
    * Confirmar que o serviço está pronto para receber pedidos.
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   ready: (request, response) => {
      sendSuccessResponse(response, 200, 'O serviço está pronto para receber pedidos.', []);
   }
};
