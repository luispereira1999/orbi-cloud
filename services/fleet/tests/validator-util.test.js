/**
 * Testes unitários das validações dos campos dos pedidos.
 *
 * @updatedAt  24-10-2026
 */


const Validator = require('../utils/validator-util');


describe('NULL_OR_EMPTY', () => {
   test.each([null, undefined, ''])('%p está vazio', (value) => {
      expect(Validator.NULL_OR_EMPTY(value)).toBe(true);
   });

   test.each([0, false, 'a', ' '])('%p não está vazio', (value) => {
      expect(Validator.NULL_OR_EMPTY(value)).toBe(false);
   });
});


describe('UUID_FORMAT', () => {
   test('aceita um UUID, em minúsculas ou maiúsculas', () => {
      expect(Validator.UUID_FORMAT('3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c')).toBe(true);
      expect(Validator.UUID_FORMAT('3F2B8C1E-9A4D-4E7B-8C2A-1D5E6F7A8B9C')).toBe(true);
   });

   test.each(['abc', '', '3f2b8c1e-9a4d-4e7b-8c2a', '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c0', undefined])('recusa %p', (value) => {
      expect(Validator.UUID_FORMAT(value)).toBe(false);
   });
});


describe('VEHICLE_CODE_FORMAT', () => {
   test('aceita ORB- seguido de 4 algarismos', () => {
      expect(Validator.VEHICLE_CODE_FORMAT('ORB-0427')).toBe(true);
   });

   test.each(['ORB-427', 'ORB-04270', 'orb-0427', 'XORB-0427', 'ORB-04A7', 'ORB0427', '', 427])('recusa %p', (value) => {
      expect(Validator.VEHICLE_CODE_FORMAT(value)).toBe(false);
   });
});


describe('BATTERY_LEVEL', () => {
   test.each([0, 1, 80, 100])('aceita %p', (value) => {
      expect(Validator.BATTERY_LEVEL(value)).toBe(true);
   });

   test.each([-1, 101, 120, 80.5, '80', null, undefined, NaN])('recusa %p', (value) => {
      expect(Validator.BATTERY_LEVEL(value)).toBe(false);
   });
});


describe('LATITUDE e LONGITUDE', () => {
   test('aceitam números dentro dos limites, incluindo os extremos', () => {
      expect(Validator.LATITUDE(32.6505)).toBe(true);
      expect(Validator.LATITUDE(-90)).toBe(true);
      expect(Validator.LATITUDE(90)).toBe(true);
      expect(Validator.LONGITUDE(-16.9088)).toBe(true);
      expect(Validator.LONGITUDE(-180)).toBe(true);
      expect(Validator.LONGITUDE(180)).toBe(true);
   });

   test('recusam números fora dos limites, texto e valores que não são números', () => {
      for (const value of [90.1, -91, '32.65', null, undefined, NaN, Infinity])
         expect(Validator.LATITUDE(value)).toBe(false);

      for (const value of [180.1, -181, '-16.9', null, undefined, NaN, Infinity])
         expect(Validator.LONGITUDE(value)).toBe(false);
   });
});


describe('MAX_CHARACTERS_LIMIT', () => {
   test('aceita um texto até ao limite e recusa um maior', () => {
      expect(Validator.MAX_CHARACTERS_LIMIT('abc', 3)).toBe(true);
      expect(Validator.MAX_CHARACTERS_LIMIT('abcd', 3)).toBe(false);
   });
});
