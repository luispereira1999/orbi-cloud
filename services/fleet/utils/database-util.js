/**
 * Contém a ligação à base de dados MySQL.
 *
 * É usado um "pool": um conjunto de ligações que são abertas uma vez e reutilizadas
 * em todos os pedidos, em vez de abrir e fechar uma ligação por cada query.
 *
 * @updatedAt  18-10-2026
 */


const mysql = require('mysql2/promise');


// os dados da ligação vêm do ficheiro '.env' (ver '.env.example')
const pool = mysql.createPool({
   host: process.env.DB_HOST,
   port: process.env.DB_PORT,
   user: process.env.DB_USER,
   password: process.env.DB_PASSWORD,
   database: process.env.DB_NAME,

   // devolve as datas como texto, tal como estão no MySQL, em vez de objetos Date do JavaScript
   dateStrings: true,
   
   // devolve as colunas DECIMAL (latitude, longitude) como números e não como texto
   decimalNumbers: true
});

module.exports = pool;