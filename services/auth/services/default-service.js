/**
 * Este ficheiro contém funções responsáveis por executar ações à base de dados MySQL que não pertencem a nenhuma tabela.
 *
 * Todas as funções devolvem um objeto { value }. Se algo correr mal na base de dados,
 * é lançado um erro, que é apanhado pelo 'try/catch' do controller.
 *
 * @updatedAt  01-10-2026
 */


const database = require('../utils/database-util');


module.exports = {
   /**
    * Verificar se a base de dados responde.
    *
    * @return  Boolean: true se a base de dados respondeu
    */
   checkConnection: async () => {
      await database.query('SELECT 1');
      return { 'value': true };
   }
};
