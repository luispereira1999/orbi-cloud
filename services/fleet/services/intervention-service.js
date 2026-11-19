/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL relacionadas com a tabela 'interventions'.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  24-10-2026
 */


const crypto = require('crypto');

const database = require('../utils/database-util');
const Intervention = require('../models/intervention');


module.exports = {
   /**
    * Obter uma intervenção pelo ID, com o nome do tipo.
    *
    * @param   String  interventionId  ID (UUID) da intervenção
    * @return  Intervention: a intervenção, ou null se não existir
    */
   selectOne_byInterventionId: async (interventionId) => {
      const sql = '\
         SELECT i.id, i.vehicle_id, t.name AS type_name, i.note, i.manager_id, i.closed_at, i.created_at, i.updated_at\
         FROM interventions i\
         INNER JOIN intervention_types t ON t.id = i.intervention_type_id\
         WHERE i.id = ?\
      ';
      const params = [interventionId];

      const [rows] = await database.query(sql, params);
      return { 'value': rows.length ? new Intervention(rows[0]) : null };
   },


   /**
    * Obter as intervenções de uma bicicleta, com o nome do tipo: a aberta primeiro e depois as fechadas, da mais recente para a mais antiga.
    *
    * @param   String  vehicleId  ID (UUID) da bicicleta
    * @return  Array: lista de intervenções (Intervention)
    */
   selectAll_byVehicleId: async (vehicleId) => {
      const sql = '\
         SELECT i.id, i.vehicle_id, t.name AS type_name, i.note, i.manager_id, i.closed_at, i.created_at, i.updated_at\
         FROM interventions i\
         INNER JOIN intervention_types t ON t.id = i.intervention_type_id\
         WHERE i.vehicle_id = ?\
         ORDER BY (i.closed_at IS NULL) DESC, i.created_at DESC, i.id\
      ';
      const params = [vehicleId];

      const [rows] = await database.query(sql, params);
      return { 'value': rows.map((row) => new Intervention(row)) };
   },


   /**
    * Abrir uma intervenção: põe a bicicleta fora de serviço e regista a intervenção, as duas coisas ou nenhuma (transação).
    * A bicicleta só passa a fora de serviço se estiver disponível e não retirada: assim, uma bicicleta
    * que já tenha uma intervenção aberta não fica com duas, mesmo com dois pedidos ao mesmo tempo.
    *
    * @param   String  vehicleId           ID (UUID) da bicicleta
    * @param   Number  interventionTypeId  ID do tipo de intervenção
    * @param   String  note                nota curta (ou null)
    * @param   String  managerId           ID (UUID) do gestor que a abre
    * @return  String: ID (UUID) da intervenção aberta, ou null se a bicicleta não estiver disponível (ou não existir)
    */
   insertOne: async (vehicleId, interventionTypeId, note, managerId) => {
      const connection = await database.getConnection();

      try {
         await connection.beginTransaction();

         // 1 = available, 3 = out_of_service (ver 02-insert-data.sql)
         const [result] = await connection.query(
            'UPDATE vehicles SET status_id = 3 WHERE id = ? AND is_deleted = FALSE AND status_id = 1',
            [vehicleId]
         );

         if (result.affectedRows === 0) {
            await connection.rollback();
            return { 'value': null };
         }

         // o ID é gerado aqui, e não pela base de dados (regra da equipa: UUID nas entidades)
         const interventionId = crypto.randomUUID();

         await connection.query(
            'INSERT INTO interventions (id, vehicle_id, intervention_type_id, note, manager_id) VALUES (?, ?, ?, ?, ?)',
            [interventionId, vehicleId, interventionTypeId, note, managerId]
         );

         await connection.commit();
         return { 'value': interventionId };
      } catch (exception) {
         await connection.rollback();
         throw exception;
      } finally {
         // devolve a ligação ao pool, aconteça o que acontecer
         connection.release();
      }
   },


   /**
    * Fechar uma intervenção: regista a data de fecho e põe a bicicleta outra vez disponível, as duas coisas ou nenhuma (transação).
    * Só fecha se a intervenção for dessa bicicleta e ainda estiver aberta: assim, dois pedidos ao mesmo tempo não a fecham duas vezes.
    * Fechar não tem regra extra: a bicicleta fica disponível mesmo abaixo de 20% de bateria ou fora de uma zona
    * (nesse caso continua sinalizada, mas o cliente não a vê no mapa).
    *
    * @param   String  vehicleId       ID (UUID) da bicicleta
    * @param   String  interventionId  ID (UUID) da intervenção
    * @return  Number: 1 se fechou, 0 se não havia nenhuma intervenção aberta com esse ID nessa bicicleta
    */
   updateOne_close_byInterventionId: async (vehicleId, interventionId) => {
      const connection = await database.getConnection();

      try {
         await connection.beginTransaction();

         const [result] = await connection.query(
            'UPDATE interventions SET closed_at = NOW() WHERE id = ? AND vehicle_id = ? AND closed_at IS NULL',
            [interventionId, vehicleId]
         );

         if (result.affectedRows === 0) {
            await connection.rollback();
            return { 'value': 0 };
         }

         // 3 = out_of_service, 1 = available (ver 02-insert-data.sql)
         await connection.query(
            'UPDATE vehicles SET status_id = 1 WHERE id = ? AND status_id = 3',
            [vehicleId]
         );

         await connection.commit();
         return { 'value': 1 };
      } catch (exception) {
         await connection.rollback();
         throw exception;
      } finally {
         connection.release();
      }
   }
};
