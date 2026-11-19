/*
 * Cria a tabela das regiões, que definem a taxa de IVA das zonas de operação.
 *
 * @updatedAt  23-10-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Regiões onde há zonas de operação, com a taxa de IVA de cada uma.
 * Os valores são fixos e inseridos em 04-insert-regions.sql: acrescentar uma região é inserir uma linha.
 * A Frota envia a taxa à Faturação quando cria o tarifário de uma zona.
 */
CREATE TABLE regions (
    id INT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    vat_rate DECIMAL(5, 2) NOT NULL -- percentagem (ex: 22.00)
);
