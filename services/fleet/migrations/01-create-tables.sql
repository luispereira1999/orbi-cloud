/*
 * Cria as tabelas da base de dados do microsserviço de Frota.
 *
 * @updatedAt  18-10-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Estados de uma bicicleta (disponível, em uso e fora de serviço).
 * Os valores são fixos e inseridos em 02-insert-data.sql.
 */
CREATE TABLE vehicle_statuses (
    id INT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
);

/*
 * Bicicletas do inventário.
 * A bateria e a localização ficam vazias até chegar a primeira telemetria.
 * Retirar uma bicicleta não apaga o registo: coloca-se 'is_deleted' = TRUE (soft delete),
 * e o código continua ocupado.
 */
CREATE TABLE vehicles (
    id CHAR(36) PRIMARY KEY, -- UUID gerado no código (é o que vai no QR)
    code VARCHAR(8) NOT NULL UNIQUE, -- formato ORB-0000
    status_id INT NOT NULL DEFAULT 1,
    battery TINYINT UNSIGNED, -- percentagem (0 a 100)
    latitude DECIMAL(9, 6),
    longitude DECIMAL(9, 6),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (status_id) REFERENCES vehicle_statuses (id)
);

/*
 * Tipos de intervenção (carregamento, reparação e reposicionamento).
 * Os valores são fixos e inseridos em 02-insert-data.sql.
 */
CREATE TABLE intervention_types (
    id INT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
);

/*
 * Intervenções de manutenção registadas pelos gestores.
 * Enquanto 'closed_at' estiver vazio, a intervenção está aberta e a bicicleta fica fora de serviço.
 * Cada bicicleta só pode ter uma intervenção aberta (verificado no código).
 */
CREATE TABLE interventions (
    id CHAR(36) PRIMARY KEY, -- UUID gerado no código
    vehicle_id CHAR(36) NOT NULL,
    intervention_type_id INT NOT NULL,
    note VARCHAR(255),
    manager_id CHAR(36) NOT NULL, -- gestor que a abriu (utilizador da Autenticação, por isso sem chave estrangeira)
    closed_at TIMESTAMP NULL, -- vazio = intervenção aberta
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, -- data de abertura
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id),
    FOREIGN KEY (intervention_type_id) REFERENCES intervention_types (id)
);