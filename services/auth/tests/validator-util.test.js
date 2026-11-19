/**
 * Testes unitários das validações dos campos dos pedidos ('utils/validator-util.js').
 *
 * @updatedAt  14-10-2026
 */


const Validator = require('../utils/validator-util');


describe('NULL_OR_EMPTY', () => {
   test.each([null, undefined, ''])('%p é vazio', (value) => {
      expect(Validator.NULL_OR_EMPTY(value)).toBe(true);
   });

   test.each([' ', 'a', 0, false])('%p não é vazio', (value) => {
      expect(Validator.NULL_OR_EMPTY(value)).toBe(false);
   });
});


describe('MIN_CHARACTERS_LIMIT e MAX_CHARACTERS_LIMIT', () => {
   test('aceita os limites exatos', () => {
      expect(Validator.MIN_CHARACTERS_LIMIT('abcdef', 6)).toBe(true);
      expect(Validator.MAX_CHARACTERS_LIMIT('abcdef', 6)).toBe(true);
   });

   test('recusa um caracter abaixo ou acima do limite', () => {
      expect(Validator.MIN_CHARACTERS_LIMIT('abcde', 6)).toBe(false);
      expect(Validator.MAX_CHARACTERS_LIMIT('abcdefg', 6)).toBe(false);
   });
});


describe('POSITIVE_INTEGER', () => {
   test.each([1, '3', 42])('%p é um inteiro positivo', (value) => {
      expect(Validator.POSITIVE_INTEGER(value)).toBe(true);
   });

   test.each([0, -1, '01', 1.5, 'abc', ''])('%p não é um inteiro positivo', (value) => {
      expect(Validator.POSITIVE_INTEGER(value)).toBe(false);
   });
});


describe('UUID_FORMAT', () => {
   test('aceita um UUID gerado pelo Node', () => {
      expect(Validator.UUID_FORMAT(require('crypto').randomUUID())).toBe(true);
   });

   test.each(['123', '3f2b8c1e-9a4d-4e7b-8c2a', '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9z'])('%p não é um UUID', (value) => {
      expect(Validator.UUID_FORMAT(value)).toBe(false);
   });
});


describe('EMAIL_FORMAT', () => {
   test.each(['ana@exemplo.pt', 'ana.martins+orbi@mail.exemplo.pt'])('%p é um email válido', (value) => {
      expect(Validator.EMAIL_FORMAT(value)).toBe(true);
   });

   test.each(['ana', 'ana@', 'ana@exemplo', '@exemplo.pt', 'ana martins@exemplo.pt'])('%p não é um email válido', (value) => {
      expect(Validator.EMAIL_FORMAT(value)).toBe(false);
   });
});


describe('PASSWORD_FORMAT', () => {
   test('aceita uma palavra-passe com maiúscula, minúscula, número e caracter especial', () => {
      expect(Validator.PASSWORD_FORMAT('Orbi2026!')).toBe(true);
   });

   test.each([
      ['sem maiúscula', 'orbi2026!'],
      ['sem minúscula', 'ORBI2026!'],
      ['sem número', 'OrbiOrbi!'],
      ['sem caracter especial', 'Orbi2026']
   ])('recusa uma palavra-passe %s', (description, value) => {
      expect(Validator.PASSWORD_FORMAT(value)).toBe(false);
   });
});
