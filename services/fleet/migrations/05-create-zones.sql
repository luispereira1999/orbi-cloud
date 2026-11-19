/*
 * Cria a tabela das zonas de operação.
 *
 * @updatedAt  23-10-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Zonas de operação, onde se podem iniciar e terminar viagens.
 * O contorno é um polígono: uma lista de pontos [{ latitude, longitude }, ...], com pelo menos 3.
 * As zonas não se removem (remover uma zona com bicicletas em uso impediria os clientes de terminar a viagem).
 * Numa posição dentro de várias zonas, conta a criada primeiro ('created_at' mais antigo).
 */
CREATE TABLE zones (
    id CHAR(36) PRIMARY KEY, -- UUID gerado no código
    name VARCHAR(100) NOT NULL UNIQUE,
    region_id INT NOT NULL,
    boundary JSON NOT NULL, -- contorno: [{ "latitude": 32.65, "longitude": -16.91 }, ...]
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (region_id) REFERENCES regions (id)
);
