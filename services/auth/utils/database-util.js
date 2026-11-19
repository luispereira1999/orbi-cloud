/**
 * Contém a ligação à base de dados MySQL.
 *
 * É usado um "pool": um conjunto de ligações que são abertas uma vez e reutilizadas
 * em todos os pedidos, em vez de abrir e fechar uma ligação por cada query.
 *
 * @updatedAt  01-10-2026
 */


const mysql = require('mysql2/promise');


const pool = mysql.createPool({
   host: process.env.DB_HOST,
   port: process.env.DB_PORT,
   user: process.env.DB_USER,
   password: process.env.DB_PASSWORD,
   database: process.env.DB_NAME,

   // trata as datas como strings ao invés de converter automaticamente para objetos Date do javascript
   dateStrings: true
});

module.exports = pool;
