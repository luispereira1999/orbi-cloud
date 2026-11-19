/**
 * Gera o token de uma bicicleta, com que o equipamento (o simulador) se autentica para enviar a telemetria.
 *
 * Uso: 'npm run generate-vehicle-token -- <ID da bicicleta>' (o ID é o 'id' que a API devolve quando o gestor cria a bicicleta).
 * Para guardar só o token num ficheiro: 'npm run --silent generate-vehicle-token -- <ID> > token.txt'.
 *
 * O token tem o perfil 'vehicle' e o ID da bicicleta no 'sub', dura um ano e só vale na telemetria dessa bicicleta.
 * Precisa das chaves RSA (ver 'npm run generate-keys') e do '.env'. Não usa a base de dados nem a rede.
 *
 * @updatedAt  27-10-2026
 */


require('dotenv').config();

const vehicleId = process.argv[2];

if (!vehicleId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(vehicleId)) {
   console.error('Indicar o ID (UUID) da bicicleta: npm run generate-vehicle-token -- <ID da bicicleta>');
   process.exit(1);
}

const TokenUtil = require('../utils/token-util');

// o ID do token tem de ser igual ao do endereço da telemetria, que a Frota guarda em minúsculas
console.log(TokenUtil.generateVehicleToken(vehicleId.toLowerCase()));
