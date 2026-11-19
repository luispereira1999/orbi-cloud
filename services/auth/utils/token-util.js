/**
 * Contém as funções para gerar e validar os tokens JWT.
 *
 * Os tokens são assinados com a chave privada (algoritmo RS256), que só este serviço conhece.
 * O gateway e os outros serviços validam-nos com a chave pública correspondente.
 *
 * @updatedAt  19-11-2026
 */


const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');


// a chave privada é lida uma vez no arranque, do mesmo caminho onde o 'npm run generate-keys' a cria
// (se não existir, o serviço não arranca)
const privateKeyPath = path.resolve(__dirname, '..', process.env.JWT_PRIVATE_KEY_PATH || 'keys/private.pem');
if (!fs.existsSync(privateKeyPath))
   throw new Error(`A chave privada não existe em '${privateKeyPath}'. Correr 'npm run generate-keys'.`);

const privateKey = fs.readFileSync(privateKeyPath);

// a chave pública é obtida a partir da privada, para as duas serem sempre do mesmo par
const publicKey = crypto.createPublicKey(privateKey);

// a mesma chave pública em formato JWK (JSON), para ser publicada no endpoint JWKS
const publicJwk = publicKey.export({ format: 'jwk' });

// 'kid' (key ID): etiqueta da chave que assinou o token, que vai no header do token e na chave publicada.
// quem valida o token usa-a para saber qual das chaves publicadas deve usar (só faz diferença quando as chaves forem trocadas).
// é calculada a partir da própria chave pública (hash SHA-256), por isso não precisa de configuração
const keyId = crypto.createHash('sha256')
   .update(JSON.stringify({ e: publicJwk.e, kty: publicJwk.kty, n: publicJwk.n }))
   .digest('base64url');


// validade do token de uma bicicleta: o equipamento não consegue iniciar sessão de novo, por isso dura um ano
const vehicleTokenExpiresIn = '365d';


module.exports = {
   /**
    * Gerar o token de uma bicicleta (para o equipamento enviar a telemetria), assinado com a chave privada (RS256).
    * Tem o perfil 'vehicle' e o ID da bicicleta no 'sub'. O gateway só o aceita na rota da telemetria dessa bicicleta.
    *
    * @param   String  vehicleId  ID (UUID) da bicicleta
    * @return  String: token JWT
    */
   generateVehicleToken: (vehicleId) => {
      return jwt.sign({ role: 'vehicle' }, privateKey, {
         algorithm: 'RS256',
         keyid: keyId,
         subject: vehicleId,
         issuer: process.env.JWT_ISSUER,
         expiresIn: vehicleTokenExpiresIn
      });
   },


   /**
    * Gerar o token de acesso de um utilizador, assinado com a chave privada (RS256).
    * O token leva o ID ('sub'), o perfil ('role') e o emissor ('iss'), e no header a etiqueta da chave ('kid').
    *
    * @param   User  user  utilizador a quem o token é emitido (usa 'id' e 'role')
    * @return  String: token JWT
    */
   generateAccessToken: (user) => {
      // dados guardados dentro do token (não colocar aqui informação sensível, o conteúdo do token pode ser lido por qualquer pessoa)
      const data = {
         role: user.role
      };

      return jwt.sign(data, privateKey, {
         algorithm: 'RS256',
         keyid: keyId,
         subject: user.id,
         issuer: process.env.JWT_ISSUER,
         expiresIn: process.env.JWT_EXPIRES_IN
      });
   },


   /**
    * Validar a assinatura, o emissor e a validade de um token de acesso.
    * Se não for válido, lança um erro.
    *
    * @param   String  token  token JWT, sem o prefixo 'Bearer '
    * @return  Object: conteúdo do token ({ sub, role, iat, exp, iss })
    */
   verifyAccessToken: (token) => {
      return jwt.verify(token, publicKey, {
         // só aceita RS256: impede que alguém mude o algoritmo no header do token para contornar a validação
         algorithms: ['RS256'],
         issuer: process.env.JWT_ISSUER
      });
   },


   /**
    * Obter as chaves públicas no formato JWKS (JSON Web Key Set), para o gateway e os outros serviços validarem os tokens.
    * A chave privada nunca sai deste serviço.
    *
    * @return  Object: conjunto de chaves públicas ({ keys: [{ kty, n, e, kid, use, alg }] })
    */
   getPublicKeys: () => {
      return {
         keys: [
            // 'use: sig' indica que a chave serve para validar assinaturas
            { ...publicJwk, kid: keyId, use: 'sig', alg: 'RS256' }
         ]
      };
   }
};
