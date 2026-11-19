/**
 * Contém as funções de cálculo com coordenadas GPS: se um ponto está dentro de uma zona e a distância entre dois pontos.
 * Feitas sem bibliotecas (decisão da equipa).
 *
 * @updatedAt  23-10-2026
 */


// raio médio da Terra, em metros (usado no cálculo da distância)
const earthRadiusMeters = 6371000;


module.exports = {
   /**
    * Verificar se um ponto está dentro de um polígono (o contorno de uma zona).
    * Usa o método do "raio": traça uma linha a partir do ponto e conta quantas vezes cruza os lados do polígono;
    * um número ímpar de cruzamentos quer dizer que o ponto está dentro.
    *
    * @param   Object  point     ponto: { latitude, longitude }
    * @param   Array   polygon   contorno: [{ latitude, longitude }, ...] (pelo menos 3 pontos)
    * @return  Boolean: true se o ponto estiver dentro
    */
   isPointInPolygon: (point, polygon) => {
      let inside = false;

      // percorre os lados do polígono: cada lado vai do ponto 'j' (anterior) ao ponto 'i'
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
         const xi = polygon[i].longitude, yi = polygon[i].latitude;
         const xj = polygon[j].longitude, yj = polygon[j].latitude;

         // o lado cruza a linha horizontal do ponto, à direita do ponto?
         const crosses = (yi > point.latitude) !== (yj > point.latitude)
            && point.longitude < ((xj - xi) * (point.latitude - yi)) / (yj - yi) + xi;

         if (crosses)
            inside = !inside;
      }

      return inside;
   },


   /**
    * Encontrar a zona onde está um ponto. Se estiver dentro de várias, conta a criada primeiro
    * (por isso as zonas têm de vir ordenadas da mais antiga para a mais recente).
    *
    * @param   Object  point  ponto: { latitude, longitude }
    * @param   Array   zones  zonas (Zone), da criada primeiro para a mais recente
    * @return  Zone: a zona, ou null se o ponto estiver fora de todas
    */
   findZone: (point, zones) => {
      return zones.find((zone) => module.exports.isPointInPolygon(point, zone.boundary)) ?? null;
   },


   /**
    * Calcular a distância em linha reta entre dois pontos na superfície da Terra (fórmula de Haversine).
    *
    * @param   Object  pointA  ponto: { latitude, longitude }
    * @param   Object  pointB  ponto: { latitude, longitude }
    * @return  Number: distância em metros
    */
   distanceInMeters: (pointA, pointB) => {
      const toRadians = (degrees) => (degrees * Math.PI) / 180;

      const deltaLatitude = toRadians(pointB.latitude - pointA.latitude);
      const deltaLongitude = toRadians(pointB.longitude - pointA.longitude);

      const a = Math.sin(deltaLatitude / 2) ** 2
         + Math.cos(toRadians(pointA.latitude)) * Math.cos(toRadians(pointB.latitude)) * Math.sin(deltaLongitude / 2) ** 2;

      return 2 * earthRadiusMeters * Math.asin(Math.sqrt(a));
   }
};
