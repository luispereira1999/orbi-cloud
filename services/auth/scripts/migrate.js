/**
 * Atualiza a base de dados: corre, por ordem, os ficheiros .sql da pasta 'migrations/' que ainda não foram aplicados.
 *
 * Correr depois de criar a base de dados e sempre que houver ficheiros novos em 'migrations/' (ex: depois de um 'git pull'):
 *   npm run migrate
 *
 * Os ficheiros já aplicados ficam registados na tabela 'migrations', por isso só correm uma vez
 * e os dados que já existem não são apagados.
 *
 * Regras:
 *   - o nome do ficheiro começa por um número, que define a ordem (01-..., 02-..., 03-...);
 *   - um ficheiro já aplicado nunca se altera: para mudar a base de dados, cria-se um ficheiro novo;
 *   - cada ficheiro deve ter uma só alteração, porque no MySQL um CREATE ou ALTER TABLE não se desfaz se o ficheiro falhar a meio.
 *
 * @updatedAt  14-10-2026
 */


// carregar as variáveis do ficheiro '.env' antes de tudo o resto
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');


const migrationsFolder = path.join(__dirname, '..', 'migrations');


/**
 * Correr os ficheiros .sql que ainda não foram aplicados.
 *
 * @return  void
 */
async function migrate() {
   const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,

      // cada ficheiro tem várias instruções SQL (só é permitido aqui, nunca na ligação usada pela API)
      multipleStatements: true
   });

   try {
      // tabela onde ficam registados os ficheiros já aplicados
      await connection.query('\
         CREATE TABLE IF NOT EXISTS migrations (\
            id INT AUTO_INCREMENT PRIMARY KEY,\
            name VARCHAR(255) NOT NULL UNIQUE,\
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP\
         )\
      ');

      const [rows] = await connection.query('SELECT name FROM migrations');
      const applied = rows.map((row) => row.name);

      // ficheiros .sql da pasta, por ordem do nome
      const files = fs.readdirSync(migrationsFolder)
         .filter((file) => file.endsWith('.sql'))
         .sort();

      const pending = files.filter((file) => !applied.includes(file));
      if (pending.length === 0) {
         console.log('A base de dados já está atualizada.');
         return;
      }

      for (const file of pending) {
         const sql = fs.readFileSync(path.join(migrationsFolder, file), 'utf8');

         try {
            await connection.query(sql);
         } catch (exception) {
            // para aqui: os ficheiros seguintes podem depender deste
            console.error(`Erro em '${file}': ${exception.message}`);
            console.error('Este ficheiro não ficou registado. Corrigir o erro (e desfazer à mão o que já tiver sido criado) e correr de novo.');
            process.exitCode = 1;
            return;
         }

         await connection.query('INSERT INTO migrations (name) VALUES (?)', [file]);
         console.log(`Aplicado: ${file}`);
      }

      console.log('Base de dados atualizada.');
   } finally {
      await connection.end();
   }
}


migrate().catch((exception) => {
   console.error(`Não foi possível ligar à base de dados: ${exception.message}`);
   console.error('O container mysql-auth está a correr? Os dados no .env estão certos?');
   process.exitCode = 1;
});
