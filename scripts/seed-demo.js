/**
 * Dados de demonstração do Orbi, para experimentar o sistema sem ter de criar tudo à mão.
 * Cria (só o que ainda não existir, por isso pode correr-se várias vezes):
 *    - as zonas Funchal (Madeira) e Ponta Delgada (Açores);
 *    - um gestor (gestor@orbi.test) e um cliente (cliente@orbi.test);
 *    - seis bicicletas (ORB-0001 a ORB-0006), com a localização e a bateria enviadas pela telemetria.
 *
 * Corre-se na raiz do projeto, com o sistema em execução:
 *    npm run seed-demo
 * Precisa de 'npm ci' em 'services/auth' (o script do token das bicicletas usa as dependências dela).
 *
 * Por defeito usa o Docker Compose local (http://localhost:3000, o administrador do 'docker-compose.yml' e a chave privada
 * de 'services/auth/keys'), e as contas novas ficam com a palavra-passe 'Orbi2026!'.
 * Noutro local, muda-se com as variáveis de ambiente BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_PASSWORD e JWT_PRIVATE_KEY_PATH.
 * @updatedAt 2026-11-19
 */

const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');

// zonas do design: um retângulo aproximado do centro de cada cidade
const ZONES = [
   {
      name: 'Funchal',
      region: 'Madeira',
      boundary: [
         { latitude: 32.6600, longitude: -16.9300 }, { latitude: 32.6600, longitude: -16.8900 },
         { latitude: 32.6400, longitude: -16.8900 }, { latitude: 32.6400, longitude: -16.9300 }
      ]
   },
   {
      name: 'Ponta Delgada',
      region: 'Açores',
      boundary: [
         { latitude: 37.7500, longitude: -25.6900 }, { latitude: 37.7500, longitude: -25.6500 },
         { latitude: 37.7350, longitude: -25.6500 }, { latitude: 37.7350, longitude: -25.6900 }
      ]
   }
];

// bicicletas dentro das zonas; a ORB-0003 e a ORB-0006 têm pouca bateria, para aparecerem sinalizadas ao gestor
const VEHICLES = [
   { code: 'ORB-0001', battery: 86, latitude: 32.6485, longitude: -16.9080 },
   { code: 'ORB-0002', battery: 64, latitude: 32.6512, longitude: -16.9150 },
   { code: 'ORB-0003', battery: 12, latitude: 32.6450, longitude: -16.9010 },
   { code: 'ORB-0004', battery: 91, latitude: 37.7412, longitude: -25.6690 },
   { code: 'ORB-0005', battery: 55, latitude: 37.7430, longitude: -25.6750 },
   { code: 'ORB-0006', battery: 18, latitude: 37.7395, longitude: -25.6620 }
];

const MANAGER = { name: 'Rui Sousa', email: 'gestor@orbi.test' };
const CUSTOMER = { name: 'Ana Silva', email: 'cliente@orbi.test' };


/**
 * Obter a configuração: os valores das variáveis de ambiente ou, sem elas, os do Docker Compose local.
 * @return {object} O endereço, o administrador, a palavra-passe das contas novas e a chave privada.
 */
function getConfig() {
   return {
      baseUrl: (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
      adminEmail: process.env.ADMIN_EMAIL || 'admin@orbi.test',
      adminPassword: process.env.ADMIN_PASSWORD || 'Orbi2026!',
      demoPassword: process.env.DEMO_PASSWORD || 'Orbi2026!',
      privateKeyPath: path.resolve(process.env.JWT_PRIVATE_KEY_PATH || path.join(rootDir, 'services/auth/keys/private.pem'))
   };
}


const config = getConfig();


/**
 * Fazer um pedido ao gateway.
 * @param {string} method O método HTTP.
 * @param {string} urlPath O caminho, ex: /api/zones.
 * @param {string|null} token O token a enviar.
 * @param {object} [body] O corpo JSON.
 * @return {Promise<{status: number, body: object}>} A resposta.
 */
async function call(method, urlPath, token, body) {
   const response = await fetch(config.baseUrl + urlPath, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
   });
   const text = await response.text();
   let json = {};
   try { json = JSON.parse(text); } catch { json = { message: text.slice(0, 200) }; }
   return { status: response.status, body: json };
}


/**
 * Parar o script com uma mensagem de erro.
 * @param {string} message O que correu mal.
 * @param {{status: number, body: object}} [response] A resposta que falhou.
 */
function fail(message, response) {
   console.error(`Erro: ${message}${response ? ` (HTTP ${response.status}: ${response.body.message || ''})` : ''}`);
   process.exit(1);
}


/**
 * Iniciar sessão.
 * @param {string} email O email.
 * @param {string} password A palavra-passe.
 * @return {Promise<string|null>} O token, ou null se o email ou a palavra-passe estiverem errados.
 */
async function login(email, password) {
   const response = await call('POST', '/api/auth/login', null, { email, password });
   return response.status === 200 ? response.body.token : null;
}


/**
 * Garantir que uma conta existe com o perfil indicado, e iniciar sessão com ela.
 * @param {{name: string, email: string}} account O nome e o email da conta.
 * @param {string} role O perfil (customer ou manager).
 * @param {string} adminToken O token do administrador, para mudar o perfil.
 * @return {Promise<string>} O token da conta, já com o perfil certo.
 */
async function ensureAccount(account, role, adminToken) {
   let response = await call('POST', '/api/auth/signup', null, { name: account.name, email: account.email, password: config.demoPassword });
   if (response.status === 201) {
      console.log(`Conta criada: ${account.email}`);
   } else if (response.status !== 409) {
      fail(`não foi possível criar a conta ${account.email}`, response);
   }

   // o perfil confirma-se sempre, para a conta servir mesmo que já existisse
   response = await call('GET', `/api/users?email=${encodeURIComponent(account.email)}`, adminToken);
   const user = (response.body.data || []).find((item) => item.email === account.email);
   if (!user) fail(`a conta ${account.email} não foi encontrada`, response);
   if (user.isDeleted) fail(`a conta ${account.email} foi removida e o email continua ocupado`);

   if (user.role !== role) {
      response = await call('PATCH', `/api/users/${user.id}/role`, adminToken, { role });
      if (response.status !== 200) fail(`não foi possível dar o perfil ${role} a ${account.email}`, response);
      console.log(`Perfil de ${account.email}: ${role}`);
   }

   const token = await login(account.email, config.demoPassword);
   if (!token) fail(`a conta ${account.email} já existia com outra palavra-passe`);
   return token;
}


/**
 * Gerar o token de uma bicicleta, com o script da Autenticação e a chave privada do local escolhido.
 * @param {string} vehicleId O ID da bicicleta.
 * @return {string} O token.
 */
function generateVehicleToken(vehicleId) {
   return execFileSync(process.execPath, ['scripts/generate-vehicle-token.js', vehicleId], {
      cwd: path.join(rootDir, 'services/auth'),
      env: { ...process.env, JWT_PRIVATE_KEY_PATH: config.privateKeyPath, JWT_ISSUER: 'orbi-auth', JWT_EXPIRES_IN: '7d' },
      encoding: 'utf8'
   }).trim();
}


(async () => {
   console.log(`Endereço: ${config.baseUrl}\n`);

   const status = await call('GET', '/api', null).catch(() => null);
   if (!status || status.status !== 200) fail('o gateway não responde (o sistema está em execução?)');

   const adminToken = await login(config.adminEmail, config.adminPassword);
   if (!adminToken) fail(`não foi possível entrar como ${config.adminEmail}`);

   // 1. zonas
   let response = await call('GET', '/api/zones', adminToken);
   const zoneNames = (response.body.data || []).map((zone) => zone.name);
   for (const zone of ZONES) {
      if (zoneNames.includes(zone.name)) {
         console.log(`A zona ${zone.name} já existe.`);
         continue;
      }
      response = await call('POST', '/api/zones', adminToken, zone);
      if (response.status !== 201) fail(`não foi possível criar a zona ${zone.name}`, response);
      console.log(`Zona criada: ${zone.name}`);
   }

   // 2. contas (o gestor adiciona as bicicletas, por isso cria-se antes delas)
   const managerToken = await ensureAccount(MANAGER, 'manager', adminToken);
   await ensureAccount(CUSTOMER, 'customer', adminToken);

   // 3. bicicletas e telemetria
   response = await call('GET', '/api/vehicles', managerToken);
   const existing = new Map((response.body.data || []).map((vehicle) => [vehicle.code, vehicle]));
   for (const vehicle of VEHICLES) {
      let current = existing.get(vehicle.code);
      if (!current) {
         response = await call('POST', '/api/vehicles', managerToken, { code: vehicle.code });
         if (response.status !== 201) fail(`não foi possível adicionar a bicicleta ${vehicle.code}`, response);
         current = response.body.data[0];
         console.log(`Bicicleta adicionada: ${vehicle.code}`);
      }

      const vehicleToken = generateVehicleToken(current.id);
      response = await call('POST', `/api/vehicles/${current.id}/telemetry`, vehicleToken, {
         battery: vehicle.battery, latitude: vehicle.latitude, longitude: vehicle.longitude
      });
      if (response.status !== 200) fail(`a telemetria da bicicleta ${vehicle.code} falhou`, response);
   }
   console.log('Localização e bateria das bicicletas atualizadas.');

   console.log(`\nPronto. Contas (palavra-passe: ${process.env.DEMO_PASSWORD ? 'a da DEMO_PASSWORD' : config.demoPassword}):`);
   console.log(`   administrador  ${config.adminEmail}`);
   console.log(`   gestor         ${MANAGER.email}`);
   console.log(`   cliente        ${CUSTOMER.email}`);
})().catch((error) => {
   console.error('Erro inesperado:', error.message);
   process.exit(1);
});
