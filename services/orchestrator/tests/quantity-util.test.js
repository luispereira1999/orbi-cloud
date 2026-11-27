/**
 * Testes unitários da leitura e da escrita dos valores de processador e de memória do Kubernetes.
 *
 * @updatedAt  27-11-2026
 */


const { parseCpu, parseMemory, formatCpu, formatMemory } = require('../utils/quantity-util');


describe('parseCpu', () => {
   test.each([
      ['500m', 500],
      ['1m', 1],
      ['0.5', 500],
      ['1', 1000],
      ['1.5', 1500],
      ['2', 2000],
      ['0.1', 100],
      ['0.25', 250],
      ['0', 0]
   ])('lê %p como %i milésimos de núcleo', (text, millicores) => {
      expect(parseCpu(text)).toBe(millicores);
   });

   test.each(['', 'abc', '-1', '1.5x', '500 m', 'm', '1e3', '0.0005', '1.5m', ' 1'])('não percebe %p (devolve null)', (text) => {
      expect(parseCpu(text)).toBeNull();
   });

   test.each([500, null, undefined, {}])('um valor que não é texto devolve null (%p)', (value) => {
      expect(parseCpu(value)).toBeNull();
   });
});


describe('parseMemory', () => {
   test.each([
      ['1000', 1000],
      ['1Ki', 1024],
      ['512Mi', 536870912],
      ['1Gi', 1073741824],
      ['1Ti', 1099511627776],
      ['0.5Gi', 536870912],
      ['1k', 1000],
      ['500M', 500000000],
      ['1G', 1000000000],
      ['1T', 1000000000000]
   ])('lê %p como %i bytes', (text, bytes) => {
      expect(parseMemory(text)).toBe(bytes);
   });

   test.each(['', 'abc', '-1Mi', '512MB', '512mi', '1K', '512 Mi', 'Mi', '1.5'])('não percebe %p (devolve null)', (text) => {
      expect(parseMemory(text)).toBeNull();
   });

   test.each([512, null, undefined, []])('um valor que não é texto devolve null (%p)', (value) => {
      expect(parseMemory(value)).toBeNull();
   });
});


describe('formatCpu e formatMemory', () => {
   test('escrevem no formato do Kubernetes', () => {
      expect(formatCpu(500)).toBe('500m');
      expect(formatCpu(1000)).toBe('1000m');
      expect(formatMemory(512)).toBe('512Mi');
      expect(formatMemory(1024)).toBe('1024Mi');
   });

   test('o que se escreve volta a ler-se igual', () => {
      expect(parseCpu(formatCpu(250))).toBe(250);
      expect(parseMemory(formatMemory(128))).toBe(128 * 1024 * 1024);
   });
});
