/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL relacionadas com a tabela 'regions'.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  23-10-2026
 */


const database = require('../utils/database-util');


module.exports = {
   /**
    * Obter uma região pelo nome (sem distinguir maiúsculas nem acentos: 'acores' encontra 'Açores').
    *
    * @param   String  name  nome da região (ex: 'Madeira')
    * @return  Object: { id, name, vatRate }, ou null se não existir
    */
   selectOne_byName: async (name) => {
      const sql = '\
         SELECT id, name, vat_rate\
         FROM regions\
         WHERE name = ?\
      ';
      const params = [name];

      const [rows] = await database.query(sql, params);
      if (!rows.length)
         return { 'value': null };

      return { 'value': { id: rows[0].id, name: rows[0].name, vatRate: rows[0].vat_rate } };
   }
};
