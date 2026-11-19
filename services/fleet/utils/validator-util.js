/**
 * Contém as validações para verificar se os campos que são recebidos nos pedidos HTTP são válidos.
 *
 * @updatedAt  23-10-2026
 */


module.exports = {
   // se um valor é nulo ou vazio
   NULL_OR_EMPTY: (value) => value === null || value === undefined || value === '',


   // se um texto tem o formato de um UUID, ex: '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c'
   UUID_FORMAT: (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value)),


   // se um texto tem o formato do código de uma bicicleta: 'ORB-' seguido de 4 algarismos, ex: 'ORB-0427'
   VEHICLE_CODE_FORMAT: (value) => /^ORB-[0-9]{4}$/.test(String(value)),


   // se é um nível de bateria: um número inteiro de 0 a 100 (ex: 80; não aceita '80', 80.5 nem 120)
   BATTERY_LEVEL: (value) => Number.isInteger(value) && value >= 0 && value <= 100,


   // se é uma latitude: um número de -90 a 90 (ex: 32.6505)
   LATITUDE: (value) => typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90,


   // se é uma longitude: um número de -180 a 180 (ex: -16.9088)
   LONGITUDE: (value) => typeof value === 'number' && Number.isFinite(value) && value >= -180 && value <= 180,


   // se é um preço: um número maior ou igual a 0 (ex: 1.5)


   // se um texto não ultrapassou um limite máximo de caracteres
   MAX_CHARACTERS_LIMIT: (value, maxCharacters) => String(value).length <= maxCharacters
};