/**
 * Cria o servidor, define as configurações iniciais e as rotas.
 *
 * @updatedAt  11-12-2026
 */


const express = require('express');
const swaggerUi = require('swagger-ui-express');
const swaggerDocument = require('./public/swagger/swagger.json');
const { sendFailureResponse } = require('./utils/response-util');


// iniciar servidor
const app = express();

// necessário para ler o body (JSON) dos pedidos POST, PUT e PATCH
app.use(express.json());

// rotas
const defaultRoute = require('./routes/default-route');
const healthRoute = require('./routes/health-route');
const authRoute = require('./routes/auth-route');
const userRoute = require('./routes/user-route');
const internalRoute = require('./routes/internal-route');

app.use('/api', defaultRoute);
app.use('/api/auth', authRoute);
app.use('/api/users', userRoute);
// rotas internas: só se usam dentro da rede privada, porque o gateway não encaminha '/internal'
// (ex: '/internal/jwks.json', onde o gateway e os microsserviços vão buscar a chave pública para validar os tokens)
app.use('/internal', internalRoute);

// verificações de saúde do Kubernetes (ficam fora de '/api', porque não passam pelo gateway)
app.use('/health', healthRoute);

// documentação OpenAPI (gerada com 'npm run api-docs')
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// rota quando uma rota não existe
app.use((request, response) => {
   sendFailureResponse(response, 404, 'Rota não encontrada.');
});

// erros não tratados (ex: pedido com o body com JSON inválido)
// (sem isto, o servidor responde com uma página HTML que mostra os caminhos dos ficheiros do servidor)
app.use((error, request, response, next) => {
   if (error.type === 'entity.parse.failed')
      return sendFailureResponse(response, 400, 'O body do pedido não é um JSON válido.');

   console.error(error);
   sendFailureResponse(response, 500, 'Ocorreu um erro no servidor.');
});

module.exports = app;
