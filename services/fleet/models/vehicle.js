/**
 * Contém a classe com o modelo da bicicleta que a aplicação recebe da API.
 *
 * @updatedAt  18-10-2026
 */


module.exports = class Vehicle {
   constructor(data) {
      this.id = data.id ?? null;
      this.code = data.code ?? null;
      this.status = data.status_name ?? null;
      this.battery = data.battery ?? null;
      this.latitude = data.latitude ?? null;
      this.longitude = data.longitude ?? null;
      this.createdAt = data.created_at ?? null;
      this.updatedAt = data.updated_at ?? null;
   }
};