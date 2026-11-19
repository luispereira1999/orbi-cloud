/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL relacionadas com a tabela 'users'.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  14-10-2026
 */


const crypto = require('crypto');

const database = require('../utils/database-util');
const User = require('../models/user');


module.exports = {
   /**
    * Inserir um utilizador novo, com o perfil por defeito da tabela (1 = customer).
    *
    * @param   String  name   nome do utilizador
    * @param   String  email  email do utilizador
    * @param   String  hash   hash bcrypt da palavra-passe
    * @return  String: ID (UUID) do utilizador inserido
    */
   insertOne: async (name, email, hash) => {
      // o ID é gerado aqui, e não pela base de dados (ver CLAUDE.md)
      const userId = crypto.randomUUID();

      const sql = '\
         INSERT INTO users (id, name, email, password)\
         VALUES (?, ?, ?, ?)\
      ';
      const params = [userId, name, email, hash];

      await database.query(sql, params);
      return { 'value': userId };
   },


   /**
    * Obter um utilizador pelo ID.
    *
    * @param   String  userId  ID (UUID) do utilizador
    * @return  User: instância da classe, ou null se não existir
    */
   selectOne_byUserId: async (userId) => {
      const sql = '\
         SELECT u.id, u.name, u.email, r.name AS role_name, u.is_deleted, u.created_at, u.updated_at\
         FROM users u\
         INNER JOIN roles r ON r.id = u.role_id\
         WHERE u.id = ?\
         LIMIT 1\
      ';
      const params = [userId];

      const [results] = await database.query(sql, params);
      if (results.length === 0)
         return { 'value': null };

      return { 'value': new User(results[0]) };
   },


   /**
    * Obter um utilizador pelo email, incluindo os removidos (o email de um utilizador removido continua ocupado).
    *
    * @param   String  email  email do utilizador
    * @return  User: instância da classe, ou null se não existir
    */
   selectOne_byEmail: async (email) => {
      const sql = '\
         SELECT u.id, u.name, u.email, r.name AS role_name, u.is_deleted, u.created_at, u.updated_at\
         FROM users u\
         INNER JOIN roles r ON r.id = u.role_id\
         WHERE u.email = ?\
         LIMIT 1\
      ';
      const params = [email];

      const [results] = await database.query(sql, params);
      if (results.length === 0)
         return { 'value': null };

      return { 'value': new User(results[0]) };
   },


   /**
    * Obter os utilizadores cujo email contém um texto, incluindo os removidos, ordenados pelo nome.
    *
    * @param   String  email     parte do email a pesquisar ('' para todos)
    * @param   String  roleName  só os utilizadores com este perfil (ex: 'customer'), ou null para todos
    * @return  Array<User>: lista de utilizadores (vazia se não houver nenhum)
    */
   selectAll_byEmail: async (email, roleName) => {
      // no LIKE, '%' quer dizer "qualquer texto" e '_' quer dizer "um caracter qualquer"
      // problema: um email pesquisado com '%' devolvia todos
      // solução: pôr uma '\' antes, para serem pesquisados como texto (ex: 'a_b' passa a '%a\_b%')
      const emailSearch = '%' + email.replace(/[\\%_]/g, '\\$&') + '%';

      let sql = '\
         SELECT u.id, u.name, u.email, r.name AS role_name, u.is_deleted, u.created_at, u.updated_at\
         FROM users u\
         INNER JOIN roles r ON r.id = u.role_id\
         WHERE u.email LIKE ?\
      ';
      const params = [emailSearch];

      if (roleName) {
         sql += ' AND r.name = ?';
         params.push(roleName);
      }

      sql += ' ORDER BY u.name, u.email';

      const [results] = await database.query(sql, params);
      return { 'value': results.map((result) => new User(result)) };
   },


   /**
    * Obter vários utilizadores pelos IDs, de qualquer perfil e incluindo os removidos, ordenados pelo nome.
    *
    * @param   Array<String>  userIds  IDs (UUID) dos utilizadores
    * @return  Array<User>: lista de utilizadores encontrados (os IDs que não existem são ignorados)
    */
   selectAll_byUserIds: async (userIds) => {
      // o '?' do 'IN (?)' é substituído pela lista de IDs: com 3 IDs, a query fica 'IN (id1, id2, id3)'
      const sql = '\
         SELECT u.id, u.name, u.email, r.name AS role_name, u.is_deleted, u.created_at, u.updated_at\
         FROM users u\
         INNER JOIN roles r ON r.id = u.role_id\
         WHERE u.id IN (?)\
         ORDER BY u.name, u.email\
      ';
      const params = [userIds];

      const [results] = await database.query(sql, params);
      return { 'value': results.map((result) => new User(result)) };
   },


   /**
    * Obter o hash da palavra-passe pelo email, ignorando os utilizadores removidos (para não iniciarem sessão).
    *
    * @param   String  email  email do utilizador
    * @return  String: hash da palavra-passe, ou null se o utilizador não existir ou tiver sido removido
    */
   selectOne_password_byEmail: async (email) => {
      const sql = '\
         SELECT password\
         FROM users\
         WHERE email = ? AND is_deleted = FALSE\
         LIMIT 1\
      ';
      const params = [email];

      const [results] = await database.query(sql, params);
      if (results.length === 0)
         return { 'value': null };

      return { 'value': results[0].password };
   },


   /**
    * Obter o hash da palavra-passe pelo ID.
    *
    * @param   String  userId  ID (UUID) do utilizador
    * @return  String: hash da palavra-passe, ou null se o utilizador não existir
    */
   selectOne_password_byUserId: async (userId) => {
      const sql = '\
         SELECT password\
         FROM users\
         WHERE id = ?\
         LIMIT 1\
      ';
      const params = [userId];

      const [results] = await database.query(sql, params);
      if (results.length === 0)
         return { 'value': null };

      return { 'value': results[0].password };
   },


   /**
    * Alterar a palavra-passe de um utilizador.
    *
    * @param   String  userId  ID (UUID) do utilizador
    * @param   String  hash    hash bcrypt da palavra-passe nova
    * @return  Number: número de linhas encontradas (0 se o utilizador não existir)
    */
   updateOne_password_byUserId: async (userId, hash) => {
      const sql = '\
         UPDATE users\
         SET password = ?\
         WHERE id = ?\
      ';
      const params = [hash, userId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   },


   /**
    * Contar os utilizadores ativos (não removidos) com um perfil.
    *
    * @param   String  roleName  nome do perfil (ex: 'admin')
    * @return  Number: número de utilizadores
    */
   selectCount_byRole: async (roleName) => {
      const sql = '\
         SELECT COUNT(*) AS total\
         FROM users u\
         INNER JOIN roles r ON r.id = u.role_id\
         WHERE r.name = ? AND u.is_deleted = FALSE\
      ';
      const params = [roleName];

      const [results] = await database.query(sql, params);
      return { 'value': results[0].total };
   },


   /**
    * Mudar o perfil de um utilizador.
    *
    * @param   String  userId    ID (UUID) do utilizador
    * @param   String  roleName  nome do perfil novo ('customer', 'manager' ou 'admin')
    * @return  Number: número de linhas encontradas (0 se o utilizador não existir)
    */
   updateOne_role_byUserId: async (userId, roleName) => {
      const sql = '\
         UPDATE users\
         SET role_id = (SELECT id FROM roles WHERE name = ?)\
         WHERE id = ?\
      ';
      const params = [roleName, userId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   },


   /**
    * Remover um utilizador (soft delete: o registo fica na tabela, com 'is_deleted' = TRUE).
    *
    * @param   String  userId  ID (UUID) do utilizador
    * @return  Number: número de linhas encontradas (0 se o utilizador não existir)
    */
   deleteOne_byUserId: async (userId) => {
      const sql = '\
         UPDATE users\
         SET is_deleted = TRUE\
         WHERE id = ?\
      ';
      const params = [userId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   },


   /**
    * Alterar o nome e o email de um utilizador.
    *
    * @param   String  userId  ID (UUID) do utilizador
    * @param   String  name    nome novo
    * @param   String  email   email novo
    * @return  Number: número de linhas encontradas (0 se o utilizador não existir)
    */
   updateOne_byUserId: async (userId, name, email) => {
      const sql = '\
         UPDATE users\
         SET name = ?, email = ?\
         WHERE id = ?\
      ';
      const params = [name, email, userId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   }
};
