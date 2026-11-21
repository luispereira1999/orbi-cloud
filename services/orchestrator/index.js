/**
 * Ponto inicial do microsserviço Orquestrador.
 *
 * @updatedAt  21-11-2026
 */


// carregar as variáveis do ficheiro '.env' antes de tudo o resto
// (tem de ficar em primeiro lugar, porque os outros ficheiros já leem o 'process.env')
require('dotenv').config();

const app = require('./app');


const port = Number(process.env.PORT);

// sem uma porta válida, o serviço não arranca
// (sem ela, o Node escolhia uma porta qualquer sem avisar)
if (!Number.isInteger(port) || port < 1 || port > 65535)
   throw new Error('Falta no \'.env\' a porta do serviço (PORT).');

// se o servidor não conseguir arrancar (ex: porta ocupada), o erro chega a esta função
const server = app.listen(port, (error) => {
   if (error) {
      console.error(`Não foi possível iniciar o servidor na porta ${port}: ${error.message}`);
      process.exit(1);
   }

   console.log(`Servidor iniciado em http://localhost:${port}/api`);
});

// o Kubernetes pede ao processo para terminar com o sinal SIGTERM:
// deixa de aceitar pedidos novos, acaba os que estão a meio e termina
// (sem isto, o Node ignora o sinal e o container só para quando o Kubernetes o mata, 30 segundos depois)
process.on('SIGTERM', () => {
   console.log('Pedido para terminar recebido (SIGTERM). A parar o servidor...');
   server.close(() => process.exit(0));
});
