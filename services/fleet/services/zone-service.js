/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL relacionadas com a tabela 'zones'.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  23-10-2026
 */


const crypto = require('crypto');

const database = require('../utils/database-util');
const Zone = require('../models/zone');


module.exports = {
   /**
    * Obter todas as zonas de operação, da criada primeiro para a mais recente
    * (numa posição dentro de várias zonas, conta a criada primeiro).
    *
    * @return  Array: lista de zonas (Zone)
    */
   selectAll: async () => {
      const sql = '\
         SELECT z.id, z.name, r.name AS region_name, z.boundary, z.created_at, z.updated_at\
         FROM zones z\
         INNER JOIN regions r ON r.id = z.region_id\
         ORDER BY z.created_at, z.id\
      ';

      const [rows] = await database.query(sql);
      return { 'value': rows.map((row) => new Zone(row)) };
   },


   /**
    * Obter uma zona de operação pelo ID.
    *
    * @param   String  zoneId  ID (UUID) da zona
    * @return  Zone: a zona, ou null se não existir
    */
   selectOne_byZoneId: async (zoneId) => {
      const sql = '\
         SELECT z.id, z.name, r.name AS region_name, z.boundary, z.created_at, z.updated_at\
         FROM zones z\
         INNER JOIN regions r ON r.id = z.region_id\
         WHERE z.id = ?\
      ';
      const params = [zoneId];

      const [rows] = await database.query(sql, params);
      return { 'value': rows.length ? new Zone(rows[0]) : null };
   },


   /**
    * Inserir uma zona de operação nova.
    *
    * @param   String  name      nome da zona (único)
    * @param   Number  regionId  ID da região
    * @param   Array   boundary  contorno: [{ latitude, longitude }, ...]
    * @return  String: ID (UUID) da zona inserida
    */
   insertOne: async (name, regionId, boundary) => {
      // o ID é gerado aqui, e não pela base de dados (regra da equipa: UUID nas entidades)
      const zoneId = crypto.randomUUID();

      const sql = '\
         INSERT INTO zones (id, name, region_id, boundary)\
         VALUES (?, ?, ?, ?)\
      ';
      // a coluna é JSON: a lista de pontos vai como texto JSON
      const params = [zoneId, name, regionId, JSON.stringify(boundary)];

      await database.query(sql, params);
      return { 'value': zoneId };
   },


   /**
    * Alterar o nome, a região e o contorno de uma zona de operação.
    *
    * @param   String  zoneId    ID (UUID) da zona
    * @param   String  name      nome novo (único)
    * @param   Number  regionId  ID da região nova
    * @param   Array   boundary  contorno novo: [{ latitude, longitude }, ...]
    * @return  Number: número de linhas alteradas (0 se a zona não existir)
    */
   updateOne_byZoneId: async (zoneId, name, regionId, boundary) => {
      const sql = '\
         UPDATE zones\
         SET name = ?, region_id = ?, boundary = ?\
         WHERE id = ?\
      ';
      const params = [name, regionId, JSON.stringify(boundary), zoneId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   }
};
