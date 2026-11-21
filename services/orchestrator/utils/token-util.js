/**
 * Contém as funções para ler e validar os tokens JWT.
 *
 * Os tokens são assinados pela Autenticação com a chave privada (algoritmo RS256).
 * O Orquestrador só os valida, com a chave pública obtida no JWKS da Autenticação (nunca tem a chave privada).
 *
 * @updatedAt  21-11-2026
 */


const jwt = require('jsonwebtoken');


// sem o emissor, o Orquestrador não arranca (todos os tokens seriam recusados)
if (!process.env.JWT_ISSUER)
   throw new Error('Falta no \'.env\' o emissor dos tokens (JWT_ISSUER).');


module.exports = {
   /**
    * Obter a etiqueta da chave que assinou o token ('kid' do header), sem validar o token.
    *
    * @param   String  token  token JWT, sem o prefixo 'Bearer '
    * @return  String: 'kid' do header, ou null se o token estiver mal formado ou não tiver 'kid'
    */
   getKeyId: (token) => {
      const decoded = jwt.decode(token, { complete: true });
      return decoded?.header?.kid ?? null;
   },


   /**
    * Validar a assinatura, o emissor e a validade de um token de acesso.
    * Se não for válido, lança um erro.
    *
    * @param   String     token      token JWT, sem o prefixo 'Bearer '
    * @param   KeyObject  publicKey  chave pública com o 'kid' do token
    * @return  Object: conteúdo do token ({ sub, role, iat, exp, iss })
    */
   verifyAccessToken: (token, publicKey) => {
      return jwt.verify(token, publicKey, {
         // só aceita RS256: impede que alguém mude o algoritmo no header do token para contornar a validação
         algorithms: ['RS256'],
         issuer: process.env.JWT_ISSUER
      });
   }
};
