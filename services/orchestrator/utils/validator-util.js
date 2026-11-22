/**
 * Contém as validações para verificar se os campos que são recebidos nos pedidos HTTP são válidos.
 *
 * @updatedAt  22-11-2026
 */


module.exports = {
   // se um valor é nulo ou vazio
   NULL_OR_EMPTY: (value) => value === null || value === undefined || value === '',


   // se um valor é um objeto JSON (e não uma lista, um texto ou um número)
   IS_OBJECT: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),


   // se um texto não ultrapassou um limite máximo de caracteres
   MAX_CHARACTERS_LIMIT: (value, maxCharacters) => String(value).length <= maxCharacters
};
