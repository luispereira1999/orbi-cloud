/**
 * Contém a classe com o modelo do utilizador que a aplicação recebe da API.
 *
 * @updatedAt  01-10-2026
 */


module.exports = class User {
   constructor(data) {
      this.id = data.id ?? null;
      this.name = data.name ?? null;
      this.email = data.email ?? null;
      this.role = data.role_name ?? null;
      this.isDeleted = data.is_deleted !== undefined ? Boolean(data.is_deleted) : null;
      this.createdAt = data.created_at ?? null;
      this.updatedAt = data.updated_at ?? null;
   }
};
