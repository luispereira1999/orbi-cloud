/*
 * Insere os dados pré-definidos da base de dados do microsserviço de autenticação e utilizadores.
 *
 * @updatedAt  30-09-2026
 */

-- sem esta linha, os acentos ficam estragados na base de dados
SET NAMES utf8mb4;

/*
 * Perfis de acesso.
 * Os IDs são fixos porque o código depende deles (ex: um registo novo é sempre 'customer' = 1).
 */
INSERT INTO
    roles (id, name)
VALUES (1, 'customer'),
    (2, 'manager'),
    (3, 'admin');