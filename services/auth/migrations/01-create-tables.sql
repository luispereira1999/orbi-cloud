/*
 * Cria as tabelas da base de dados do microsserviço de autenticação e utilizadores.
 *
 * @updatedAt  30-09-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Perfis de acesso ao sistema (cliente, gestor e administrador).
 * Os valores são fixos e inseridos em 02-insert-data.sql.
 */
CREATE TABLE roles (
    id INT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
);

/*
 * Utilizadores do sistema com os seus dados e credenciais.
 * Cada utilizador só tem um perfil.
 * Quando um utilizador é removido:
 *   - o registo não desaparece da tabela, coloca-se 'is_deleted' = TRUE (soft delete).
 *   - o utilizador perde de imediato o acesso.
 *   - o email continua ocupado (não pode ser usado num novo registo).
 */
CREATE TABLE users (
    id CHAR(36) PRIMARY KEY, -- UUID gerado
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL, -- hash bcrypt, nunca a palavra-passe verdadeira
    role_id INT NOT NULL DEFAULT 1,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles (id)
);