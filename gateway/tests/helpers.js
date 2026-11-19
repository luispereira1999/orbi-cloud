/**
 * Contém funções de apoio aos testes unitários.
 *
 * @updatedAt  15-10-2026
 */


const crypto = require('crypto');
const jwt = require('jsonwebtoken');


module.exports = {
   /**
    * Criar uma resposta HTTP falsa, que guarda o código e o JSON enviados.
    *
    * @return  Object: resposta com 'status', 'json' e 'end' (funções do Jest, para verificar como foram chamadas)
    */
   createResponse: () => {
      const response = { headersSent: false };
      response.status = jest.fn(() => response);
      response.json = jest.fn(() => response);
      response.end = jest.fn(() => response);
      return response;
   },


   /**
    * Obter o JSON enviado numa resposta falsa.
    *
    * @param   Object  response  resposta criada com 'createResponse'
    * @return  Object: o JSON enviado ({ status, success, message, ... })
    */
   getBody: (response) => response.json.mock.calls[0][0],


   /**
    * Criar um par de chaves RSA e o JWK da chave pública, como a Autenticação o publica.
    *
    * @param   String  keyId  'kid' da chave
    * @return  Object: { privateKey, publicKey, jwk }
    */
   createKeyPair: (keyId) => {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
      const jwk = { ...publicKey.export({ format: 'jwk' }), kid: keyId, use: 'sig', alg: 'RS256' };

      return { privateKey, publicKey, jwk };
   },


   /**
    * Criar um token como os da Autenticação (RS256, com 'sub', 'role', 'iss' e o 'kid' no header).
    *
    * @param   KeyObject  privateKey  chave privada que assina o token
    * @param   Object     options     { keyId, userId, role, issuer, expiresIn } (todos opcionais)
    * @return  String: token JWT
    */
   createToken: (privateKey, options = {}) => {
      return jwt.sign({ role: options.role ?? 'customer' }, privateKey, {
         algorithm: 'RS256',
         keyid: options.keyId ?? 'key-1',
         subject: options.userId ?? crypto.randomUUID(),
         issuer: options.issuer ?? 'orbi-auth',
         expiresIn: options.expiresIn ?? '7d'
      });
   }
};
