/**
 * Ponto inicial do microsserviço de Frota.
 *
 * @updatedAt  18-10-2026
 */


// carregar as variáveis do ficheiro '.env' antes de tudo o resto
// (tem de ficar em primeiro lugar, porque a ligação à base de dados já lê o 'process.env')
require('dotenv').config();

const app = require('./app');
const database = require('./utils/database-util');


const port = process.env.PORT;

// se o servidor não conseguir arrancar (ex: porta ocupada), o erro chega a esta função
app.listen(port, (error) => {
   if (error) {
      console.error(`Não foi possível iniciar o servidor na porta ${port}: ${error.message}`);
      process.exit(1);
   }

   console.log(`Servidor iniciado em http://localhost:${port}/api`);
});

// testar a ligação à base de dados logo no arranque, para o erro não aparecer só no primeiro pedido
database.query('SELECT 1')
   .then(() => console.log('Ligação à base de dados OK.'))
   .catch((exception) => console.error(`Não foi possível ligar à base de dados (${exception.code || exception.message}). O container mysql-fleet está a correr? Os dados no .env estão certos?`));