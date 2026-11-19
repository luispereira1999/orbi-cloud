/**
 * Testes unitários do mapa de encaminhamento ('config/routes-config.js').
 *
 * @updatedAt  19-11-2026
 */


const { services, findService, isStatusRequest, isPublicRoute, getTelemetryVehicleId } = require('../config/routes-config');


const authService = services.find(service => service.id === 'auth');
const fleetService = services.find(service => service.id === 'fleet');


describe('findService', () => {
   test.each([
      '/api/auth',
      '/api/auth/login',
      '/api/users',
      '/api/users/me/password'
   ])('encaminha %s para a Autenticação', (path) => {
      expect(findService(path)).toBe(authService);
   });

   test.each([
      '/api/vehicles',
      '/api/vehicles/available',
      '/api/vehicles/3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c/telemetry',
      '/api/zones',
      '/api/zones/5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
   ])('encaminha %s para a Frota', (path) => {
      expect(findService(path)).toBe(fleetService);
   });

   test.each([
      '/api',
      '/api/fleet',
      '/api/authors',
      '/api/userss',
      '/api/vehicle',
      '/api/zoness',
      '/api/trips',
      '/api/invoices/me',
      '/internal/jwks.json',
      '/api/status/auth',
      '/api/status/fleet'
   ])('não encaminha %s para nenhum microsserviço', (path) => {
      expect(findService(path)).toBeNull();
   });
});


describe('isStatusRequest', () => {
   test('reconhece GET /api/status/auth', () => {
      expect(isStatusRequest(authService, 'GET', '/api/status/auth')).toBe(true);
   });

   test('reconhece GET /api/status/fleet, só para a Frota', () => {
      expect(isStatusRequest(fleetService, 'GET', '/api/status/fleet')).toBe(true);
      expect(isStatusRequest(authService, 'GET', '/api/status/fleet')).toBe(false);
   });

   test('só há os microsserviços de Autenticação e de Frota', () => {
      expect(services.map(service => service.id)).toEqual(['auth', 'fleet']);
   });

   test('cada serviço tem um id e prefixos que não se repetem', () => {
      const ids = services.map(service => service.id);
      const prefixes = services.flatMap(service => service.prefixes);

      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(prefixes).size).toBe(prefixes.length);
   });

   test.each([
      ['POST', '/api/status/auth'],
      ['GET', '/api/status/fleet'],
      ['GET', '/api/status/auth/extra'],
      ['GET', '/api/status']
   ])('não reconhece %s %s', (method, path) => {
      expect(isStatusRequest(authService, method, path)).toBe(false);
   });
});


describe('isPublicRoute', () => {
   test.each([
      ['POST', '/api/auth/signup'],
      ['POST', '/api/auth/login']
   ])('%s %s é pública', (method, path) => {
      expect(isPublicRoute(method, path)).toBe(true);
   });

   test.each([
      ['GET', '/api/auth/login'],
      ['POST', '/api/auth/logout'],
      ['GET', '/api/users/me'],
      ['GET', '/api/vehicles'],
      ['GET', '/api/zones'],
      ['POST', '/api/auth/login/extra']
   ])('%s %s exige token', (method, path) => {
      expect(isPublicRoute(method, path)).toBe(false);
   });
});


describe('getTelemetryVehicleId', () => {
   test('devolve o ID da bicicleta no POST da telemetria', () => {
      expect(getTelemetryVehicleId('POST', '/api/vehicles/3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c/telemetry')).toBe('3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c');
   });

   test.each([
      ['GET', '/api/vehicles/abc/telemetry'],
      ['PUT', '/api/vehicles/abc/telemetry'],
      ['POST', '/api/vehicles/abc'],
      ['POST', '/api/vehicles/abc/telemetry/extra'],
      ['POST', '/api/vehicles/telemetry'],
      ['POST', '/api/vehicles//telemetry'],
      ['POST', '/api/vehicles/a/b/telemetry'],
      ['POST', '/api/zones/abc/telemetry']
   ])('%s %s não é a telemetria', (method, path) => {
      expect(getTelemetryVehicleId(method, path)).toBeNull();
   });
});
