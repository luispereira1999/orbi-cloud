/**
 * Testes unitários da geração e da validação dos tokens JWT ('utils/token-util.js').
 *
 * @updatedAt  14-10-2026
 */


const crypto = require('crypto');
const fs = require('fs');
const jwt = require('jsonwebtoken');

const { generateAccessToken, verifyAccessToken, getPublicKeys } = require('../utils/token-util');


const user = { id: crypto.randomUUID(), role: 'customer' };
const privateKey = fs.readFileSync(process.env.JWT_PRIVATE_KEY_PATH);

// trocar o conteúdo do token sem voltar a assinar (como faria um atacante)
const changePayload = (token, changes) => {
   const [header, payload, signature] = token.split('.');
   const data = { ...JSON.parse(Buffer.from(payload, 'base64url').toString()), ...changes };
   return [header, Buffer.from(JSON.stringify(data)).toString('base64url'), signature].join('.');
};


describe('generateAccessToken', () => {
   test('o token tem o ID, o perfil, o emissor e a validade de 7 dias', () => {
      const payload = jwt.decode(generateAccessToken(user));

      expect(payload.sub).toBe(user.id);
      expect(payload.role).toBe('customer');
      expect(payload.iss).toBe('orbi-auth');
      expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
   });

   test('o token é assinado com RS256 e leva o kid da chave publicada', () => {
      const { header } = jwt.decode(generateAccessToken(user), { complete: true });

      expect(header.alg).toBe('RS256');
      expect(header.kid).toBe(getPublicKeys().keys[0].kid);
   });

   test('o token não leva dados pessoais', () => {
      const payload = jwt.decode(generateAccessToken({ ...user, email: 'ana@exemplo.pt', name: 'Ana' }));

      expect(payload).not.toHaveProperty('email');
      expect(payload).not.toHaveProperty('name');
   });
});


describe('verifyAccessToken', () => {
   test('aceita um token gerado por este serviço', () => {
      expect(verifyAccessToken(generateAccessToken(user)).sub).toBe(user.id);
   });

   test('recusa um token expirado (TokenExpiredError)', () => {
      const token = jwt.sign({ role: 'customer' }, privateKey, { algorithm: 'RS256', subject: user.id, issuer: 'orbi-auth', expiresIn: -10 });

      expect(() => verifyAccessToken(token)).toThrow(jwt.TokenExpiredError);
   });

   test('recusa um token com o conteúdo alterado (ex: perfil trocado para admin)', () => {
      const token = changePayload(generateAccessToken(user), { role: 'admin' });

      expect(() => verifyAccessToken(token)).toThrow(jwt.JsonWebTokenError);
   });

   test('recusa um token de outro emissor', () => {
      const token = jwt.sign({ role: 'customer' }, privateKey, { algorithm: 'RS256', subject: user.id, issuer: 'outro', expiresIn: '1h' });

      expect(() => verifyAccessToken(token)).toThrow(jwt.JsonWebTokenError);
   });

   test('recusa um token assinado com outra chave', () => {
      const { privateKey: otherKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
      const token = jwt.sign({ role: 'admin' }, otherKey, { algorithm: 'RS256', subject: user.id, issuer: 'orbi-auth', expiresIn: '1h' });

      expect(() => verifyAccessToken(token)).toThrow(jwt.JsonWebTokenError);
   });

   test('recusa um token sem assinatura (alg: none)', () => {
      const token = jwt.sign({ role: 'admin' }, null, { algorithm: 'none', subject: user.id, issuer: 'orbi-auth' });

      expect(() => verifyAccessToken(token)).toThrow(jwt.JsonWebTokenError);
   });

   test('recusa um token assinado com HS256 usando a chave pública como segredo', () => {
      const publicKey = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' });
      const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ role: 'admin', sub: user.id, iss: 'orbi-auth', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
      const signature = crypto.createHmac('sha256', publicKey).update(`${header}.${payload}`).digest('base64url');

      expect(() => verifyAccessToken(`${header}.${payload}.${signature}`)).toThrow(jwt.JsonWebTokenError);
   });
});


describe('getPublicKeys', () => {
   test('publica uma chave RSA para validar assinaturas, sem a parte privada', () => {
      const { keys } = getPublicKeys();

      expect(keys).toHaveLength(1);
      expect(keys[0]).toMatchObject({ kty: 'RSA', use: 'sig', alg: 'RS256' });
      for (const privatePart of ['d', 'p', 'q', 'dp', 'dq', 'qi'])
         expect(keys[0]).not.toHaveProperty(privatePart);
   });

   test('a chave publicada valida os tokens gerados', () => {
      const publicKey = crypto.createPublicKey({ key: getPublicKeys().keys[0], format: 'jwk' });

      expect(() => jwt.verify(generateAccessToken(user), publicKey, { algorithms: ['RS256'] })).not.toThrow();
   });
});


describe('generateVehicleToken', () => {
   const vehicleId = crypto.randomUUID();
   const { generateVehicleToken } = require('../utils/token-util');

   test('tem o perfil "vehicle", o ID da bicicleta no "sub", o emissor e o "kid"', () => {
      const token = generateVehicleToken(vehicleId);
      const decoded = jwt.decode(token, { complete: true });

      expect(decoded.payload).toMatchObject({ sub: vehicleId, role: 'vehicle', iss: process.env.JWT_ISSUER });
      expect(decoded.header).toMatchObject({ alg: 'RS256' });
      expect(decoded.header.kid).toEqual(expect.any(String));
   });

   test('dura um ano', () => {
      const { payload } = jwt.decode(generateVehicleToken(vehicleId), { complete: true });

      expect((payload.exp - payload.iat) / 86400).toBe(365);
   });

   test('valida-se com a mesma chave pública dos tokens dos utilizadores', () => {
      expect(verifyAccessToken(generateVehicleToken(vehicleId))).toMatchObject({ sub: vehicleId, role: 'vehicle' });
   });
});
