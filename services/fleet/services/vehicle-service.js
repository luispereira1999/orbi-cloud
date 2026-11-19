/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL relacionadas com a tabela 'vehicles'.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  23-10-2026
 */


const crypto = require('crypto');

const database = require('../utils/database-util');
const Vehicle = require('../models/vehicle');


module.exports = {
   /**
    * Obter todas as bicicletas do inventário (sem as retiradas), ordenadas pelo código.
    *
    * @return  Array: lista de bicicletas (Vehicle)
    */
   selectAll: async () => {
      const sql = '\
         SELECT v.id, v.code, s.name AS status_name, v.battery, v.latitude, v.longitude, v.created_at, v.updated_at\
         FROM vehicles v\
         INNER JOIN vehicle_statuses s ON s.id = v.status_id\
         WHERE v.is_deleted = FALSE\
         ORDER BY v.code\
      ';

      const [rows] = await database.query(sql);

      // cada linha do MySQL passa a ter o formato da API (ver models/vehicle.js)
      return { 'value': rows.map((row) => new Vehicle(row)) };
   },


   /**
    * Obter as bicicletas que aparecem no mapa do cliente: disponíveis, com a localização conhecida e com bateria igual ou acima do limiar
    * (falta ver se estão dentro de uma zona e a distância ao cliente, que se calculam no controller).
    *
    * @param   Number  minBattery  nível de bateria mínimo (ex: 20)
    * @return  Array: lista de bicicletas (Vehicle)
    */
   selectAll_available: async (minBattery) => {
      const sql = '\
         SELECT v.id, v.code, s.name AS status_name, v.battery, v.latitude, v.longitude, v.created_at, v.updated_at\
         FROM vehicles v\
         INNER JOIN vehicle_statuses s ON s.id = v.status_id\
         WHERE v.is_deleted = FALSE AND v.status_id = 1 AND v.battery >= ?\
            AND v.latitude IS NOT NULL AND v.longitude IS NOT NULL\
      ';
      const params = [minBattery];

      const [rows] = await database.query(sql, params);
      return { 'value': rows.map((row) => new Vehicle(row)) };
   },


   /**
    * Obter uma bicicleta do inventário (sem as retiradas) pelo ID.
    *
    * @param   String  vehicleId  ID (UUID) da bicicleta
    * @return  Vehicle: a bicicleta, ou null se não existir
    */
   selectOne_byVehicleId: async (vehicleId) => {
      const sql = '\
         SELECT v.id, v.code, s.name AS status_name, v.battery, v.latitude, v.longitude, v.created_at, v.updated_at\
         FROM vehicles v\
         INNER JOIN vehicle_statuses s ON s.id = v.status_id\
         WHERE v.id = ? AND v.is_deleted = FALSE\
      ';
      const params = [vehicleId];

      const [rows] = await database.query(sql, params);

      // sem linhas, a bicicleta não existe (ou foi retirada)
      return { 'value': rows.length ? new Vehicle(rows[0]) : null };
   },


   /**
    * Inserir uma bicicleta nova, com o estado por defeito da tabela (1 = available).
    *
    * @param   String  code  código da bicicleta (ex: 'ORB-0427')
    * @return  String: ID (UUID) da bicicleta inserida
    */
   insertOne: async (code) => {
      // o ID é gerado aqui, e não pela base de dados (regra da equipa: UUID nas entidades)
      const vehicleId = crypto.randomUUID();

      const sql = '\
         INSERT INTO vehicles (id, code)\
         VALUES (?, ?)\
      ';
      const params = [vehicleId, code];

      await database.query(sql, params);
      return { 'value': vehicleId };
   },


   /**
    * Alterar o código de uma bicicleta do inventário (sem as retiradas).
    *
    * @param   String  vehicleId  ID (UUID) da bicicleta
    * @param   String  code       código novo (ex: 'ORB-0428')
    * @return  Number: número de linhas alteradas (0 se a bicicleta não existir)
    */
   updateOne_code_byVehicleId: async (vehicleId, code) => {
      const sql = '\
         UPDATE vehicles\
         SET code = ?\
         WHERE id = ? AND is_deleted = FALSE\
      ';
      const params = [code, vehicleId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   },


   /**
    * Guardar a telemetria de uma bicicleta do inventário (sem as retiradas): o nível de bateria e a localização.
    *
    * @param   String  vehicleId  ID (UUID) da bicicleta
    * @param   Number  battery    nível de bateria (0 a 100)
    * @param   Number  latitude   latitude (ex: 32.6505)
    * @param   Number  longitude  longitude (ex: -16.9088)
    * @return  Number: número de linhas alteradas (0 se a bicicleta não existir)
    */
   updateOne_telemetry_byVehicleId: async (vehicleId, battery, latitude, longitude) => {
      const sql = '\
         UPDATE vehicles\
         SET battery = ?, latitude = ?, longitude = ?\
         WHERE id = ? AND is_deleted = FALSE\
      ';
      const params = [battery, latitude, longitude, vehicleId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   },


   /**
    * Retirar uma bicicleta do inventário (soft delete: o registo fica, para manter o histórico).
    * Só retira se estiver disponível: assim, se for aberta uma intervenção ao mesmo tempo, não é retirada.
    *
    * @param   String  vehicleId  ID (UUID) da bicicleta
    * @return  Number: número de linhas alteradas (0 se já não estiver disponível ou não existir)
    */
   deleteOne_byVehicleId: async (vehicleId) => {
      const sql = '\
         UPDATE vehicles\
         SET is_deleted = TRUE\
         WHERE id = ? AND is_deleted = FALSE AND status_id = 1\
      ';
      const params = [vehicleId];

      const [result] = await database.query(sql, params);
      return { 'value': result.affectedRows };
   }
};