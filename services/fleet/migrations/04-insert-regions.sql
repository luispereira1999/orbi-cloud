/*
 * Insere as regiões pré-definidas e a taxa de IVA de cada uma.
 *
 * @updatedAt  23-10-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Regiões.
 * Os IDs são fixos para os dados serem iguais em todos os computadores.
 */
INSERT INTO
    regions (id, name, vat_rate)
VALUES (1, 'Madeira', 22.00),
    (2, 'Açores', 16.00);
