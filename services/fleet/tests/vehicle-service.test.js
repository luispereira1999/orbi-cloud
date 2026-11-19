/**
 * Testes unitários das consultas que mudam as bicicletas (a telemetria e retirar uma bicicleta do inventário).
 *
 * A base de dados é falsa: verifica-se o SQL e os valores enviados.
 *
 * @updatedAt  19-11-2026
 */


jest.mock('../utils/database-util');

const database = require('../utils/database-util');
const VehicleService = require('../services/vehicle-service');
const { validId } = require('./helpers');


describe('updateOne_telemetry_byVehicleId', () => {
   test('guarda a bateria e a posição de uma bicicleta que não foi retirada', async () => {
      database.query.mockResolvedValue([{ affectedRows: 1 }]);

      const result = await VehicleService.updateOne_telemetry_byVehicleId(validId, 74, 32.65, -16.9);

      const [sql, params] = database.query.mock.calls[0];
      expect(sql).toContain('SET battery = ?, latitude = ?, longitude = ?');
      expect(sql).toContain('is_deleted = FALSE');
      expect(params).toEqual([74, 32.65, -16.9, validId]);
      expect(result.value).toBe(1);
   });
});


describe('deleteOne_byVehicleId', () => {
   test('só retira uma bicicleta disponível e que ainda não foi retirada', async () => {
      database.query.mockResolvedValue([{ affectedRows: 0 }]);

      const result = await VehicleService.deleteOne_byVehicleId(validId);

      const [sql, params] = database.query.mock.calls[0];
      expect(sql).toContain('SET is_deleted = TRUE');
      expect(sql).toContain('is_deleted = FALSE');
      expect(sql).toContain('status_id = 1');
      expect(params).toEqual([validId]);
      expect(result.value).toBe(0);
   });
});
