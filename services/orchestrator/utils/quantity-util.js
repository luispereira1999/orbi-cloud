/**
 * Contém as funções que leem e escrevem os valores de processador e de memória no formato do Kubernetes.
 *
 * O Kubernetes escreve os recursos como texto, com unidades:
 *   - processador: em núcleos ("1", "0.5") ou em milésimos de núcleo ("500m"); "500m" é igual a "0.5";
 *   - memória: em bytes ("1000"), com as unidades de 1024 ("Ki", "Mi", "Gi", "Ti") ou de 1000 ("k", "M", "G", "T").
 * Para os comparar, o Orquestrador passa-os a números: o processador em milésimos de núcleo e a memória em bytes.
 *
 * Usado para ler os recursos do cluster e da configuração (ex: MAX_CPU, MAX_MEMORY e os mínimos do LimitRange)
 * e para escrever os manifestos. Os valores das ações já chegam em números (milésimos de núcleo e MiB).
 *
 * @updatedAt  27-11-2026
 */


// unidades da memória, em bytes (as com 'i' são potências de 1024; as outras, de 1000)
const memoryUnits = {
   '': 1,
   Ki: 1024,
   Mi: 1024 ** 2,
   Gi: 1024 ** 3,
   Ti: 1024 ** 4,
   k: 1000,
   M: 1000 ** 2,
   G: 1000 ** 3,
   T: 1000 ** 4
};


module.exports = {
   /**
    * Ler um valor de processador do Kubernetes, em milésimos de núcleo.
    *
    * @param   String  text  valor do Kubernetes (ex: '500m', '0.5', '1')
    * @return  Number: milésimos de núcleo (ex: 500), ou null se o texto não for um valor válido
    */
   parseCpu: (text) => {
      if (typeof text !== 'string')
         return null;

      const match = /^(\d+(?:\.\d+)?)(m?)$/.exec(text);
      if (!match)
         return null;

      // com 'm', já está em milésimos de núcleo; sem 'm', está em núcleos
      const millicores = match[2] === 'm' ? Number(match[1]) : Number(match[1]) * 1000;

      // o Kubernetes não aceita menos do que um milésimo de núcleo (ex: '0.0005')
      return toWholeNumber(millicores);
   },


   /**
    * Ler um valor de memória do Kubernetes, em bytes.
    *
    * @param   String  text  valor do Kubernetes (ex: '512Mi', '1Gi', '500M', '1000')
    * @return  Number: bytes (ex: 536870912), ou null se o texto não for um valor válido
    */
   parseMemory: (text) => {
      if (typeof text !== 'string')
         return null;

      const match = /^(\d+(?:\.\d+)?)(Ki|Mi|Gi|Ti|k|M|G|T)?$/.exec(text);
      if (!match)
         return null;

      // sem unidade, o valor está em bytes
      return toWholeNumber(Number(match[1]) * memoryUnits[match[2] ?? '']);
   },


   /**
    * Escrever um valor de processador no formato do Kubernetes.
    *
    * @param   Number  millicores  milésimos de núcleo (ex: 500)
    * @return  String: o valor do Kubernetes (ex: '500m')
    */
   formatCpu: (millicores) => `${millicores}m`,


   /**
    * Escrever um valor de memória no formato do Kubernetes.
    *
    * @param   Number  mebibytes  memória em MiB (ex: 512)
    * @return  String: o valor do Kubernetes (ex: '512Mi')
    */
   formatMemory: (mebibytes) => `${mebibytes}Mi`
};


/**
 * Passar um valor a número inteiro, se for inteiro.
 * As contas com decimais não são exatas (ex: 0.1 * 1000 dá 100.00000000000001): uma diferença mínima arredonda-se.
 *
 * @param   Number  value  valor a passar
 * @return  Number: o valor inteiro, ou null se não for inteiro (ex: meio milésimo de núcleo)
 */
function toWholeNumber(value) {
   const rounded = Math.round(value);

   return Math.abs(value - rounded) < 1e-9 ? rounded : null;
}
