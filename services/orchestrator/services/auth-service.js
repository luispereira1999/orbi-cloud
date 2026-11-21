/**
 * Contém as funções que pedem dados ao microsserviço de Autenticação, para validar os tokens.
 *
 * As chaves públicas (JWKS) ficam guardadas em memória, para não serem pedidas em cada pedido.
 * Todas as funções devolvem um objeto { value }.
 *
 * @updatedAt  21-11-2026
 */


const crypto = require('crypto');


const jwksUrl = process.env.JWKS_URL;
const timeout = Number(process.env.AUTH_TIMEOUT_MS);

// sem o endereço do JWKS, o Orquestrador não arranca
if (!jwksUrl)
   throw new Error('Falta no \'.env\' o endereço das chaves públicas (JWKS_URL).');

// sem um tempo máximo válido, o Orquestrador não arranca (com um valor inválido, os pedidos à Autenticação falhavam todos)
if (!Number.isInteger(timeout) || timeout <= 0)
   throw new Error('Falta no \'.env\' o tempo máximo de espera pela Autenticação, em milissegundos (AUTH_TIMEOUT_MS).');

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

      return { 'value': publicKeys.get(keyId) ?? null };
   }
};


/**
 * Pedir as chaves públicas à Autenticação e guardá-las em memória, no lugar das anteriores.
 *
 * @return  void
 */
async function fetchPublicKeys() {
   const response = await fetch(jwksUrl, { signal: AbortSignal.timeout(timeout) });

   if (!response.ok)
      throw new Error(`O JWKS respondeu ${response.status}.`);

   const { keys } = await response.json();

   publicKeys = new Map(keys.map((key) => [key.kid, crypto.createPublicKey({ key: key, format: 'jwk' })]));
   lastFetchAt = Date.now();
}
