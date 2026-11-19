/*
 * Insere os dados pré-definidos da base de dados do microsserviço de Frota.
 *
 * @updatedAt  18-10-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Estados das bicicletas.
 * Os IDs são fixos porque o código depende deles (ex: uma bicicleta nova fica 'available' = 1).
 */
INSERT INTO
    vehicle_statuses (id, name)
VALUES (1, 'available'),
    (2, 'in_use'),
    (3, 'out_of_service');

/*
 * Tipos de intervenção.
 */
INSERT INTO
    intervention_types (id, name)
VALUES (1, 'charging'),
    (2, 'repair'),
    (3, 'repositioning');