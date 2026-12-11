/**
 * Contém as funções das verificações de saúde (probes) do Kubernetes.
 *
 * O Kubernetes chama-as diretamente na porta do container, sem passar pelo gateway:
 *   - live:  se falhar, o Kubernetes reinicia o container;
 *   - ready: se falhar, o Kubernetes deixa de lhe enviar pedidos até voltar a responder.
 *
 * A 'live' não verifica a base de dados: se o MySQL estiver em baixo, reiniciar o container não resolve nada.
 * A 'ready' verifica: sem base de dados, o serviço não consegue responder aos pedidos.
 *
 * @updatedAt  11-12-2026
 */


const DefaultService = require('../services/default-service');
const { sendSuccessResponse, sendFailureResponse } = require('../utils/response-util');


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
    * Confirmar que o serviço está pronto para receber pedidos (a base de dados responde).
    *
    * @param   Request   request   pedido HTTP
    * @param   Response  response  resposta HTTP
    * @return  void
    */
   ready: async (request, response) => {
      try {
         await DefaultService.checkConnection();

         sendSuccessResponse(response, 200, 'O serviço está pronto para receber pedidos.', []);
      } catch (exception) {
         // o Kubernetes chama esta rota a cada poucos segundos: escreve só o código do erro, para não encher os registos
         console.error(`Verificação de saúde: sem ligação à base de dados (${exception.code || exception.message}).`);
         sendFailureResponse(response, 503, 'O serviço não está pronto: não consegue ligar-se à base de dados.');
      }
   }
};
