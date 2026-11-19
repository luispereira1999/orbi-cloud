/**
 * Contém funções de apoio aos testes unitários.
 *
 * @updatedAt  24-10-2026
 */


module.exports = {
   /**
    * Criar uma resposta HTTP falsa, que guarda o código e o JSON enviados.
    *
    * @return  Object: resposta com 'status' e 'json' (funções do Jest, para verificar como foram chamadas)
    */
   createResponse: () => {
      const response = {};
      response.status = jest.fn(() => response);
      response.json = jest.fn(() => response);
      return response;
   },


   /**
    * Obter o JSON enviado numa resposta falsa.
    *
    * @param   Object  response  resposta criada com 'createResponse'
    * @return  Object: o JSON enviado ({ status, success, message, ... })
    */
   getBody: (response) => response.json.mock.calls[0][0],


   // um ID (UUID) válido, para os pedidos com ':vehicleId' ou ':zoneId'
   validId: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c',


   // o contorno de uma zona de exemplo (um retângulo no Funchal)
   funchalBoundary: [
      { latitude: 32.6520, longitude: -16.9150 },
      { latitude: 32.6520, longitude: -16.9000 },
      { latitude: 32.6450, longitude: -16.9000 },
      { latitude: 32.6450, longitude: -16.9150 }
   ]
};
