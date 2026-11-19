/**
 * Cria o primeiro administrador do sistema, se ainda não existir nenhum.
 * Corre sozinho no arranque do Docker (depois das migrações), por isso basta 'docker compose up'.
 *
 * Fora do Docker: corre 'npm run create-first-admin' depois do 'npm run migrate', com as variáveis no '.env'.
 *
 * @updatedAt  14-10-2026
 */


// carregar as variáveis do ficheiro '.env' antes de tudo o resto (no Docker não existe, e vêm do 'docker-compose.yml')
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');


/**
 * Criar o primeiro administrador com os dados das variáveis de ambiente, se ainda não existir nenhum.
 *
 * @return  void
 */
async function createFirstAdmin() {
   const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME
   });

   try {
      const [admins] = await connection.query('\
         SELECT u.id\
         FROM users u\
         INNER JOIN roles r ON r.id = u.role_id\
         WHERE r.name = \'admin\' AND u.is_deleted = FALSE\
         LIMIT 1\
      ');

      if (admins.length > 0) {
         console.log('Já existe um administrador.');
         return;
      }

      const name = String(process.env.ADMIN_NAME ?? '').trim();
      const email = String(process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
      const password = String(process.env.ADMIN_PASSWORD ?? '');

      if (name === '' || email === '' || password === '') {
         console.error('Não existe nenhum administrador e faltam as variáveis ADMIN_NAME, ADMIN_EMAIL ou ADMIN_PASSWORD.');
         process.exitCode = 1;
         return;
      }

      const [users] = await connection.query('SELECT id, is_deleted FROM users WHERE email = ? LIMIT 1', [email]);

      // o email já está registado: promove-se essa conta, sem mudar a palavra-passe
      if (users.length > 0) {
         if (users[0].is_deleted) {
            console.error(`O utilizador '${email}' foi removido e não pode ser administrador. Mudar o ADMIN_EMAIL.`);
            process.exitCode = 1;
            return;
         }

         await connection.query('\
            UPDATE users\
            SET role_id = (SELECT id FROM roles WHERE name = \'admin\')\
            WHERE id = ?\
         ', [users[0].id]);

         console.log(`O utilizador '${email}' passou a administrador.`);
         return;
      }

      // nunca se guarda a palavra-passe original, só o hash
      const hash = await bcrypt.hash(password, 10);

      await connection.query('\
         INSERT INTO users (id, name, email, password, role_id)\
         VALUES (?, ?, ?, ?, (SELECT id FROM roles WHERE name = \'admin\'))\
      ', [crypto.randomUUID(), name, email, hash]);

      console.log(`Administrador criado: '${email}'.`);
   } finally {
      await connection.end();
   }
}


createFirstAdmin().catch((exception) => {
   console.error(`Não foi possível criar o primeiro administrador: ${exception.message}`);
   console.error('O container mysql-auth está a correr? Os dados no .env estão certos?');
   process.exitCode = 1;
});
