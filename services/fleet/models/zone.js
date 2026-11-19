/**
 * Contém a classe com o modelo da zona de operação que a aplicação recebe da API.
 *
 * @updatedAt  23-10-2026
 */


module.exports = class Zone {
   constructor(data) {
      this.id = data.id ?? null;
      this.name = data.name ?? null;
      this.region = data.region_name ?? null;
      // o mysql2 já devolve a coluna JSON como uma lista de pontos
      this.boundary = data.boundary ?? null;
      this.createdAt = data.created_at ?? null;
      this.updatedAt = data.updated_at ?? null;
   }
};
