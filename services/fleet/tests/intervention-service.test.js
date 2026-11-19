/**
 * Testes unitários da transação que abre uma intervenção (a bicicleta fica fora de serviço e a intervenção é registada).
 *
 * A ligação à base de dados é falsa: verifica-se que há 'commit' quando tudo corre bem e 'rollback' quando não corre.
 *
 * @updatedAt  24-10-2026
 */


jest.mock('../utils/database-util');

const database = require('../utils/database-util');
const InterventionService = require('../services/intervention-service');
const { validId } = require('./helpers');


const createConnection = () => ({
   beginTransaction: jest.fn().mockResolvedValue(),
   commit: jest.fn().mockResolvedValue(),
   rollback: jest.fn().mockResolvedValue(),
   release: jest.fn(),
   query: jest.fn()
});


describe('insertOne', () => {
   test('põe a bicicleta fora de serviço, regista a intervenção e faz commit', async () => {
      const connection = createConnection();
      connection.query
         .mockResolvedValueOnce([{ affectedRows: 1 }])
         .mockResolvedValueOnce([{ affectedRows: 1 }]);
      database.getConnection.mockResolvedValue(connection);

      const result = await InterventionService.insertOne(validId, 1, 'nota', 'gestor-1');

      // o primeiro pedido é o UPDATE da bicicleta, que só mexe se estiver disponível
      expect(connection.query.mock.calls[0][0]).toContain('UPDATE vehicles SET status_id = 3');
      expect(connection.query.mock.calls[0][0]).toContain('status_id = 1');
      expect(connection.query.mock.calls[0][1]).toEqual([validId]);

      // o segundo é o INSERT, com um ID novo (UUID) e os dados recebidos
      expect(connection.query.mock.calls[1][0]).toContain('INSERT INTO interventions');
      const params = connection.query.mock.calls[1][1];
      expect(params[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(params.slice(1)).toEqual([validId, 1, 'nota', 'gestor-1']);

      expect(connection.commit).toHaveBeenCalledTimes(1);
      expect(connection.rollback).not.toHaveBeenCalled();
      expect(connection.release).toHaveBeenCalledTimes(1);
      expect(result.value).toBe(params[0]);
   });

   test('se a bicicleta não estiver disponível, desfaz tudo e devolve null (sem criar a intervenção)', async () => {
      const connection = createConnection();
      connection.query.mockResolvedValueOnce([{ affectedRows: 0 }]);
      database.getConnection.mockResolvedValue(connection);

      const result = await InterventionService.insertOne(validId, 1, null, 'gestor-1');

      expect(result.value).toBeNull();
      expect(connection.query).toHaveBeenCalledTimes(1);
      expect(connection.rollback).toHaveBeenCalledTimes(1);
      expect(connection.commit).not.toHaveBeenCalled();
      expect(connection.release).toHaveBeenCalledTimes(1);
   });

   test('se o INSERT falhar, desfaz a mudança de estado da bicicleta, devolve a ligação e lança o erro', async () => {
      const connection = createConnection();
      connection.query
         .mockResolvedValueOnce([{ affectedRows: 1 }])
         .mockRejectedValueOnce(new Error('falhou o insert'));
      database.getConnection.mockResolvedValue(connection);

      await expect(InterventionService.insertOne(validId, 1, null, 'gestor-1')).rejects.toThrow('falhou o insert');

      expect(connection.rollback).toHaveBeenCalledTimes(1);
      expect(connection.commit).not.toHaveBeenCalled();
      expect(connection.release).toHaveBeenCalledTimes(1);
   });
});


describe('selectAll_byVehicleId', () => {
   test('pede as intervenções da bicicleta, com a aberta primeiro, e converte-as para o formato da API', async () => {
      database.query.mockResolvedValue([[
         { id: 'a', vehicle_id: validId, type_name: 'charging', note: null, manager_id: 'g1', closed_at: null, created_at: '2026-10-24 10:00:00', updated_at: '2026-10-24 10:00:00' }
      ]]);

      const result = await InterventionService.selectAll_byVehicleId(validId);

      expect(database.query.mock.calls[0][0]).toContain('ORDER BY (i.closed_at IS NULL) DESC, i.created_at DESC');
      expect(database.query.mock.calls[0][1]).toEqual([validId]);
      expect(result.value[0]).toMatchObject({ id: 'a', vehicleId: validId, type: 'charging', managerId: 'g1', closedAt: null });
   });
});


describe('updateOne_close_byInterventionId', () => {
   const interventionId = '8e4f1a2b-3c5d-4e6f-9a7b-0c1d2e3f4a5b';

   test('fecha a intervenção, põe a bicicleta disponível e faz commit', async () => {
      const connection = createConnection();
      connection.query
         .mockResolvedValueOnce([{ affectedRows: 1 }])
         .mockResolvedValueOnce([{ affectedRows: 1 }]);
      database.getConnection.mockResolvedValue(connection);

      const result = await InterventionService.updateOne_close_byInterventionId(validId, interventionId);

      // só fecha uma intervenção ainda aberta e desta bicicleta
      expect(connection.query.mock.calls[0][0]).toContain('closed_at IS NULL');
      expect(connection.query.mock.calls[0][1]).toEqual([interventionId, validId]);

      // a bicicleta só volta a disponível se estava fora de serviço
      expect(connection.query.mock.calls[1][0]).toContain('SET status_id = 1');
      expect(connection.query.mock.calls[1][0]).toContain('status_id = 3');
      expect(connection.query.mock.calls[1][1]).toEqual([validId]);

      expect(connection.commit).toHaveBeenCalledTimes(1);
      expect(connection.rollback).not.toHaveBeenCalled();
      expect(connection.release).toHaveBeenCalledTimes(1);
      expect(result.value).toBe(1);
   });

   test('se não houver nenhuma intervenção aberta com esse ID, desfaz tudo, não mexe na bicicleta e devolve 0', async () => {
      const connection = createConnection();
      connection.query.mockResolvedValueOnce([{ affectedRows: 0 }]);
      database.getConnection.mockResolvedValue(connection);

      const result = await InterventionService.updateOne_close_byInterventionId(validId, interventionId);

      expect(result.value).toBe(0);
      expect(connection.query).toHaveBeenCalledTimes(1);
      expect(connection.rollback).toHaveBeenCalledTimes(1);
      expect(connection.commit).not.toHaveBeenCalled();
      expect(connection.release).toHaveBeenCalledTimes(1);
   });

   test('se o UPDATE da bicicleta falhar, desfaz o fecho da intervenção e lança o erro', async () => {
      const connection = createConnection();
      connection.query
         .mockResolvedValueOnce([{ affectedRows: 1 }])
         .mockRejectedValueOnce(new Error('falhou o update'));
      database.getConnection.mockResolvedValue(connection);

      await expect(InterventionService.updateOne_close_byInterventionId(validId, interventionId)).rejects.toThrow('falhou o update');

      expect(connection.rollback).toHaveBeenCalledTimes(1);
      expect(connection.commit).not.toHaveBeenCalled();
      expect(connection.release).toHaveBeenCalledTimes(1);
   });
});
