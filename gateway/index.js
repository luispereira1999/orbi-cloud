/**
 * Ponto inicial do API Gateway.
 *
 * @updatedAt  13-10-2026
 */


// carregar as variáveis do ficheiro '.env' antes de tudo o resto
require('dotenv').config();

const app = require('./app');

const port = process.env.PORT;


// se o servidor não conseguir arrancar (ex: porta ocupada), o erro chega a esta função
app.listen(port, (error) => {
   if (error) {
      console.error(`Não foi possível iniciar o gateway na porta ${port}: ${error.message}`);
      process.exit(1);
   }

   console.log(`Gateway iniciado em http://localhost:${port}/api`);
});
