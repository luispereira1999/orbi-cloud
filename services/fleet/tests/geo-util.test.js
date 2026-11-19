/**
 * Testes unitários das contas com coordenadas: ponto dentro de uma zona e distância entre dois pontos.
 *
 * @updatedAt  24-10-2026
 */


const GeoUtil = require('../utils/geo-util');
const { funchalBoundary } = require('./helpers');


describe('isPointInPolygon', () => {
   test('um ponto no meio do retângulo está dentro', () => {
      expect(GeoUtil.isPointInPolygon({ latitude: 32.648, longitude: -16.908 }, funchalBoundary)).toBe(true);
   });

   test.each([
      ['a norte', { latitude: 32.660, longitude: -16.908 }],
      ['a sul', { latitude: 32.640, longitude: -16.908 }],
      ['a este', { latitude: 32.648, longitude: -16.890 }],
      ['a oeste', { latitude: 32.648, longitude: -16.930 }]
   ])('um ponto %s do retângulo está fora', (name, point) => {
      expect(GeoUtil.isPointInPolygon(point, funchalBoundary)).toBe(false);
   });

   test('funciona com um polígono em forma de L (o canto que falta está fora)', () => {
      const lShape = [
         { latitude: 0, longitude: 0 }, { latitude: 0, longitude: 2 }, { latitude: 1, longitude: 2 },
         { latitude: 1, longitude: 1 }, { latitude: 2, longitude: 1 }, { latitude: 2, longitude: 0 }
      ];

      expect(GeoUtil.isPointInPolygon({ latitude: 0.5, longitude: 1.5 }, lShape)).toBe(true);
      expect(GeoUtil.isPointInPolygon({ latitude: 1.5, longitude: 0.5 }, lShape)).toBe(true);
      expect(GeoUtil.isPointInPolygon({ latitude: 1.5, longitude: 1.5 }, lShape)).toBe(false);
   });
});


describe('findZone', () => {
   const point = { latitude: 32.648, longitude: -16.908 };

   test('devolve a zona que contém o ponto', () => {
      const far = { name: 'Longe', boundary: [{ latitude: 10, longitude: 10 }, { latitude: 10, longitude: 11 }, { latitude: 11, longitude: 11 }] };
      const funchal = { name: 'Funchal', boundary: funchalBoundary };

      expect(GeoUtil.findZone(point, [far, funchal]).name).toBe('Funchal');
   });

   test('se o ponto estiver em várias zonas, conta a primeira da lista (a criada primeiro)', () => {
      const first = { name: 'A', boundary: funchalBoundary };
      const second = { name: 'B', boundary: funchalBoundary };

      expect(GeoUtil.findZone(point, [first, second]).name).toBe('A');
   });

   test('devolve null se o ponto estiver fora de todas as zonas, ou se não houver zonas', () => {
      expect(GeoUtil.findZone({ latitude: 0, longitude: 0 }, [{ name: 'Funchal', boundary: funchalBoundary }])).toBeNull();
      expect(GeoUtil.findZone(point, [])).toBeNull();
   });
});


describe('distanceInMeters', () => {
   test('a distância de um ponto a ele próprio é 0', () => {
      const point = { latitude: 32.6505, longitude: -16.9088 };
      expect(GeoUtil.distanceInMeters(point, point)).toBe(0);
   });

   test('0,01 graus de longitude no Funchal são cerca de 940 metros', () => {
      const distance = GeoUtil.distanceInMeters({ latitude: 32.6505, longitude: -16.9088 }, { latitude: 32.6505, longitude: -16.8988 });
      expect(distance).toBeGreaterThan(930);
      expect(distance).toBeLessThan(945);
   });

   test('1 grau de latitude são cerca de 111 quilómetros', () => {
      const distance = GeoUtil.distanceInMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
      expect(distance).toBeGreaterThan(111000);
      expect(distance).toBeLessThan(111500);
   });

   test('a distância é a mesma nos dois sentidos', () => {
      const a = { latitude: 32.65, longitude: -16.9 };
      const b = { latitude: 32.7, longitude: -16.8 };
      expect(GeoUtil.distanceInMeters(a, b)).toBeCloseTo(GeoUtil.distanceInMeters(b, a), 6);
   });
});
