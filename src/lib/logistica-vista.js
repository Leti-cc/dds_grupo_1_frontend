import { fechaCorta, fechaHora, fechaRelativa, formatoNumero, horaMinuto } from "./logistica-format.js";
import { lugarPorCoordenadas } from "./logistica-simulador.js";

/**
 * Estado del camión según su ruta: sin ruta está disponible; con una ruta planificada que todavía
 * no salió del depósito está "Lista para salir"; con la ruta iniciada, "En ruta".
 */
const ESTADOS_CAMION = Object.freeze({
  DISPONIBLE: { codigo: "DISPONIBLE", texto: "Disponible", clase: "tag-green" },
  LISTA: { codigo: "LISTA", texto: "Lista para salir", clase: "tag-violet" },
  EN_RUTA: { codigo: "EN_RUTA", texto: "En ruta", clase: "tag-blue" },
});

export function estadoCamion(camion) {
  if (camion?.rutaActiva == null) return ESTADOS_CAMION.DISPONIBLE;
  return camion.rutaActiva.fechaHoraInicio != null ? ESTADOS_CAMION.EN_RUTA : ESTADOS_CAMION.LISTA;
}

/** Dónde está el camión: el nombre si es un lugar conocido; si no, sus coordenadas. */
export function textoUbicacion({ latitud, longitud }) {
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud)) return "Sin ubicación";
  return lugarPorCoordenadas(latitud, longitud)?.nombre ?? `${latitud.toFixed(5)}, ${longitud.toFixed(5)}`;
}

export function vistaCamion(camion, ahora = Date.now()) {
  return {
    ...camion,
    patenteUrl: encodeURIComponent(camion.patente),
    conRuta: camion.rutaActiva != null,
    estadoRuta: estadoCamion(camion),
    cargaTexto: formatoNumero(camion.capacidadCarga),
    volumenTexto: formatoNumero(camion.capacidadVolumen),
    alturaTexto: formatoNumero(camion.altura),
    ubicacionTexto: textoUbicacion(camion),
    ubicacionActualizada: fechaRelativa(camion.ultimaActualizacionUbicacion, ahora),
  };
}

/** Lo único que recibe el navegador para el mapa, en el formato de /admin/logistica/mapa/datos. */
export function datosMapa(camiones, ahora = Date.now()) {
  return camiones.map((camion) => ({
    patente: camion.patente,
    latitud: camion.latitud ?? null,
    longitud: camion.longitud ?? null,
    estado: estadoCamion(camion).codigo,
    ultimaActualizacion: fechaRelativa(camion.ultimaActualizacionUbicacion, ahora),
  }));
}

export function vistaEntrega(entrega) {
  return { ...entrega, fechaCreacionTexto: fechaHora(entrega.fechaCreacion) };
}

function compararOrdenVisita(a, b) {
  return (a.ordenVisita ?? Number.MAX_SAFE_INTEGER) - (b.ordenVisita ?? Number.MAX_SAFE_INTEGER);
}

function textoConfirmacionInicio(cantidad) {
  return cantidad === 1
    ? "La entrega pasará a En camino y se notificará a las entidades y donantes."
    : `Las ${cantidad} entregas pasarán a En camino y se notificará a las entidades y donantes.`;
}

export function vistaRuta(ruta) {
  const entregas = [...(ruta.entregas ?? [])].sort(compararOrdenVisita);
  const iniciada = ruta.fechaHoraInicio != null;
  return {
    ...ruta,
    entregas,
    patenteUrl: encodeURIComponent(ruta.patenteCamion),
    fechaTexto: fechaCorta(ruta.fechaPlanificacion),
    cantidadTexto: textoCantidadEntregas(entregas.length),
    iniciada,
    estadoTexto: iniciada ? `En curso desde ${horaMinuto(ruta.fechaHoraInicio)}` : "Lista para salir",
    confirmacionInicio: textoConfirmacionInicio(entregas.length),
  };
}

export function textoCantidadEntregas(cantidad) {
  return `${cantidad} ${cantidad === 1 ? "entrega" : "entregas"}`;
}

export function textoEntregasPendientes(cantidad) {
  return cantidad === 1 ? "1 entrega pendiente" : `${cantidad} entregas pendientes`;
}
