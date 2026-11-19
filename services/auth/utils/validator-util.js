/**
 * Contém as validações para verificar se os campos que são recebidos nos pedidos HTTP são válidos.
 *
 * @updatedAt  13-10-2026
 */


module.exports = {
   // se um valor é nulo ou vazio
   NULL_OR_EMPTY: (value) => value === null || value === undefined || value === '',


   // se um texto não ultrapassou um limite mínimo de caracteres
   MIN_CHARACTERS_LIMIT: (value, minCharacters) => String(value).length >= minCharacters,


   // se um texto não ultrapassou um limite máximo de caracteres
   MAX_CHARACTERS_LIMIT: (value, maxCharacters) => String(value).length <= maxCharacters,


   // se é um número inteiro maior do que 0 (aceita número ou texto, ex: 3 ou '3')
   POSITIVE_INTEGER: (value) => /^[1-9][0-9]*$/.test(String(value)),


   // se um texto tem o formato de um UUID, ex: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c'
   UUID_FORMAT: (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value)),


   // se um texto tem um formato 'a@b.c'
   EMAIL_FORMAT: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),


   // se um texto tem um formato para uma palavra-passe, com pelo menos uma letra maiúscula, uma letra minúscula, um caracter especial e um número
   PASSWORD_FORMAT: (value) => /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[!@#$%^&*()\-_=+{};:,<.>]).+$/.test(value)
};
