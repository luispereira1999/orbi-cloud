/**
 * Cria o servidor, define as configurações iniciais e as rotas.
 *
 * O gateway é o ponto único de entrada do Orbi: a aplicação só conhece este endereço.
 * Não tem base de dados nem lógica de negócio.
 *
 * @updatedAt  11-12-2026
 */


const path = require('path');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const swaggerDocument = require('./public/swagger/swagger.json');
const { services } = require('./config/routes-config');
const { createServiceProxy, createStatusProxy } = require('./middlewares/proxy-middleware');
const { checkToken } = require('./middlewares/auth-middleware');
const { sendFailureResponse } = require('./utils/response-util');


// iniciar servidor
const app = express();

// (não se usa o 'express.json()' aqui: o gateway não lê o body dos pedidos, para ele seguir intacto para os microsserviços)

// rotas do próprio gateway
const defaultRoute = require('./routes/default-route');
const healthRoute = require('./routes/health-route');
app.use('/api', defaultRoute);

// verificações de saúde do Kubernetes (públicas; as dos microsserviços não são encaminhadas, porque ficam fora de '/api')
app.use('/health', healthRoute);

// visualizar documentação OpenAPI do sistema todo
// (fazer 'npm run api-docs' dentro da pasta de cada microsserviço e depois na pasta do gateway para gerar toda a documentação)
app.get('/api-docs/swagger.json', (request, response) => {
   response.sendFile(path.join(__dirname, 'public', 'swagger', 'swagger.json'));
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// encaminhar rotas do estado de cada microsserviço ('GET /api/status/<id>', público)
for (const service of services)
   app.use(createStatusProxy(service));

// validar o token dos pedidos que vão ser encaminhados (as rotas de cima são públicas e não passam por aqui)
app.use(checkToken);

// encaminhar rotas dos microsserviços, pelo prefixo do caminho
for (const service of services)
   app.use(createServiceProxy(service));

// rota quando uma rota não existe
app.use((request, response) => {
   sendFailureResponse(response, 404, 'Rota não encontrada.');
});

module.exports = app;
