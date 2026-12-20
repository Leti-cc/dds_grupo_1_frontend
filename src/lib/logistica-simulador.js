export const MAX_ENTREGAS_POR_LOTE = 100;

/**
 * Hace de optimizador externo en la demo: reparte las entregas entre los camiones disponibles
 * en round-robin y arma el body del webhook POST /rutas.
 */
export function armarRutasSimuladas(entregas, camiones) {
  const disponibles = camiones.filter(
    (camion) => camion.rutaActiva == null && camion.activo !== false,
  );
  if (disponibles.length === 0) {
    return [];
  }

  const rutas = disponibles.map((camion) => ({ patenteCamion: camion.patente, entregas: [] }));
  entregas.slice(0, MAX_ENTREGAS_POR_LOTE).forEach((entrega, indice) => {
    const ruta = rutas[indice % rutas.length];
    ruta.entregas.push({
      id: entrega.id,
      donacionId: entrega.donacionId,
      direccionDestino: entrega.direccionDestino,
      ordenVisita: ruta.entregas.length + 1,
    });
  });

  return rutas.filter((ruta) => ruta.entregas.length > 0);
}

/**
 * Lugares conocidos de CABA para el simulador de ubicación de la demo: ubican un camión en el
 * mapa sin GPS real. El primero es el depósito, donde nacen los camiones en Logística.
 */
export const LUGARES_DEMO = Object.freeze([
  { clave: "deposito", nombre: "Depósito (UTN Medrano)", latitud: -34.5986, longitud: -58.4202 },
  { clave: "obelisco", nombre: "Obelisco", latitud: -34.6037, longitud: -58.3816 },
  { clave: "bombonera", nombre: "La Bombonera", latitud: -34.6356, longitud: -58.3649 },
  { clave: "monumental", nombre: "Estadio Monumental", latitud: -34.5453, longitud: -58.4498 },
  { clave: "casa-rosada", nombre: "Casa Rosada", latitud: -34.6081, longitud: -58.3703 },
  { clave: "planetario", nombre: "Planetario", latitud: -34.5697, longitud: -58.4116 },
  { clave: "puerto-madero", nombre: "Puerto Madero", latitud: -34.6084, longitud: -58.3654 },
  { clave: "aeroparque", nombre: "Aeroparque", latitud: -34.5592, longitud: -58.4156 },
]);

/** El lugar elegido en el formulario, o null si la clave no es de la lista. */
export function lugarPorClave(clave) {
  return LUGARES_DEMO.find((lugar) => lugar.clave === clave) ?? null;
}
