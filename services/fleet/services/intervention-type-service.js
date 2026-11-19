/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL relacionadas com a tabela 'intervention_types'.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  24-10-2026
 */


const database = require('../utils/database-util');


module.exports = {
   /**
    * Obter o ID de um tipo de intervenção pelo nome.
    *
    * @param   String  name  nome do tipo ('charging', 'repair' ou 'repositioning')
    * @return  Number: ID do tipo, ou null se não existir
    */
   selectOne_byName: async (name) => {
      const sql = '\
         SELECT id\
         FROM intervention_types\
         WHERE name = ?\
      ';
      const params = [name];

      const [rows] = await database.query(sql, params);
      return { 'value': rows.length ? rows[0].id : null };
   }
};
