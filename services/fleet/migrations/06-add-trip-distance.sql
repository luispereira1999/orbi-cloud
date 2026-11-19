/*
 * Acrescenta à tabela das bicicletas a distância percorrida na viagem em curso.
 *
 * @updatedAt  24-10-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * A distância soma-se a cada telemetria recebida enquanto a bicicleta está em uso (da posição anterior à nova),
 * volta a 0 quando começa uma viagem e é devolvida às Viagens quando a viagem termina.
 * Assim não é preciso guardar o percurso.
 */
ALTER TABLE vehicles
    ADD COLUMN trip_distance INT UNSIGNED NOT NULL DEFAULT 0 -- metros
    AFTER longitude;
