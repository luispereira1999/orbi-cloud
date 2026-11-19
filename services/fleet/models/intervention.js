/**
 * Contém a classe com o modelo da intervenção de manutenção que a aplicação recebe da API.
 *
 * @updatedAt  24-10-2026
 */


module.exports = class Intervention {
   constructor(data) {
      this.id = data.id ?? null;
      this.vehicleId = data.vehicle_id ?? null;
      this.type = data.type_name ?? null;
      this.note = data.note ?? null;
      // ID do gestor que a abriu (o nome obtém-se na Autenticação, em 'GET /api/users?ids=')
      this.managerId = data.manager_id ?? null;
      // a data de abertura é a de criação; enquanto 'closedAt' estiver vazio, a intervenção está aberta
      this.createdAt = data.created_at ?? null;
      this.closedAt = data.closed_at ?? null;
      this.updatedAt = data.updated_at ?? null;
   }
};
