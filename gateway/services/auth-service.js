/**
 * Contém as funções que fazem pedidos ao microsserviço de Autenticação, para validar os pedidos protegidos.
 *
 * As chaves públicas (JWKS) ficam guardadas em memória, para não serem pedidas em cada pedido.
 * O utilizador ('/api/users/me') é pedido sempre, para um utilizador removido perder logo o acesso.
 *
 * @updatedAt  23-10-2026
 */


const crypto = require('crypto');
const { proxyTimeout } = require('../config/routes-config');


const jwksUrl = process.env.JWKS_URL;
const authServiceUrl = process.env.AUTH_SERVICE_URL;

// sem o endereço do JWKS, o gateway não arranca
if (!jwksUrl)
   throw new Error('Falta no \'.env\' o endereço das chaves públicas (JWKS_URL).');

// tempo mínimo entre dois pedidos ao JWKS por causa de um 'kid' desconhecido,
// para tokens com um 'kid' inventado não fazerem um pedido à Autenticação de cada vez
const refreshInterval = 30 * 1000;

// chaves públicas já obtidas, pelo 'kid' ('kid' => KeyObject)
let publicKeys = new Map();
let lastFetchAt = 0;


module.exports = {
   /**
    * Obter a chave pública com que se valida um token, pela etiqueta da chave ('kid').
    * Se o 'kid' não for conhecido (ou ainda não houver chaves), volta a pedi-las à Autenticação,
    * por exemplo quando a Autenticação ainda não tinha arrancado ou trocou de chaves.
    * Se a Autenticação não responder, lança um erro (o 'name' é 'TimeoutError' se excedeu o tempo limite).
    *
    * @param   String  keyId  'kid' do header do token
    * @return  Object: { value: KeyObject, ou null se não existir nenhuma chave com esse 'kid' }
    */
   getPublicKey: async (keyId) => {
      const canRefresh = publicKeys.size === 0 || Date.now() - lastFetchAt >= refreshInterval;

      if (!publicKeys.has(keyId) && canRefresh)
         await fetchPublicKeys();

      return { value: publicKeys.get(keyId) ?? null };
   },


   /**
    * Obter o utilizador atual do token, com o 'GET /api/users/me' da Autenticação e o mesmo header 'Authorization'.
    * Se a Autenticação não responder ou responder com um erro inesperado, lança um erro
    * (o 'name' é 'TimeoutError' se excedeu o tempo limite).
    *
    * @param   String  authorization  header 'Authorization' do pedido ('Bearer <token>')
    * @return  Object: { value: utilizador ({ id, name, email, role, ... }), ou null se a conta não existir ou tiver sido removida }
    */
   getCurrentUser: async (authorization) => {
      const response = await fetch(`${authServiceUrl}/api/users/me`, {
         headers: { authorization: authorization },
         signal: AbortSignal.timeout(proxyTimeout)
      });

      // 401: a conta não existe ou foi removida
      if (response.status === 401)
         return { value: null };

      if (!response.ok)
         throw new Error(`O '/api/users/me' respondeu ${response.status}.`);

      const body = await response.json();
      return { value: body.data[0] };
   },


   /**
    * Esquecer as chaves públicas guardadas (só para os testes).
    *
    * @return  void
    */
   clearPublicKeys: () => {
      publicKeys = new Map();
      lastFetchAt = 0;
   }
};


/**
 * Pedir as chaves públicas à Autenticação e guardá-las em memória, no lugar das anteriores.
 *
 * @return  void
 */
async function fetchPublicKeys() {
   const response = await fetch(jwksUrl, { signal: AbortSignal.timeout(proxyTimeout) });

   if (!response.ok)
      throw new Error(`O JWKS respondeu ${response.status}.`);

   const { keys } = await response.json();

   publicKeys = new Map(keys.map(key => [key.kid, crypto.createPublicKey({ key: key, format: 'jwk' })]));
   lastFetchAt = Date.now();
}
