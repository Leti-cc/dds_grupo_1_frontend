// Seguimiento público por número de donación (el que llega en los mails de DonaTrack).
// Funciones puras: la ruta /seguimiento solo pide los datos y las vistas no calculan nada.

import { pasosLinea, vistaEstado } from "./asignaciones-vista.js";
import { fechaHora, fechaRelativa } from "./logistica-format.js";

export const TEXTO_NUMERO_INVALIDO = "Ingresá solo el número de la donación (por ejemplo, 12).";

/** Valida lo que escribió la persona. Devuelve { id } o { error }; vacío no es error. */
export function leerNumeroSeguimiento(valor) {
  const texto = String(valor ?? "").trim().replace(/^#/, "");
  if (!texto) {
    return { id: null };
  }
  if (!/^\d{1,18}$/.test(texto) || Number(texto) === 0) {
    return { error: TEXTO_NUMERO_INVALIDO, texto };
  }
  return { id: texto.replace(/^0+/, "") };
}

export const textoDonacionInexistente = (id) => `No existe una donación con el número ${id}.`;

/**
 * Mensaje para la persona cuando falla la consulta de la donación. Nunca se muestra el texto
 * técnico del backend (por ejemplo "Internal Server Error"): cada caso tiene su explicación.
 */
export function mensajeErrorSeguimiento(error, id) {
  const status = error?.status;
  if (status === 404) return textoDonacionInexistente(id);
  if (status === 400) return TEXTO_NUMERO_INVALIDO;
  if (status === 429) {
    return error.mensajeUsuario ?? "Hiciste muchas consultas seguidas. Esperá un momento y volvé a intentar.";
  }
  if (status === 0 || status === undefined) {
    return "El seguimiento no está disponible en este momento. Probá de nuevo en unos minutos.";
  }
  return `No pudimos consultar la donación #${id} en este momento. Probá de nuevo en unos minutos.`;
}

/**
 * Una donación puede tener varias entregas en Logística (si una no se recibió y se replanificó).
 * Interesa la última: la de fecha de creación más nueva; sin fecha, la de id mayor (los ObjectId
 * de Mongo empiezan con un timestamp).
 */
export function ultimaEntrega(entregas) {
  const lista = Array.isArray(entregas) ? entregas.filter(Boolean) : [];
  return lista.reduce((ultima, entrega) => {
    if (!ultima) {
      return entrega;
    }
    const a = String(entrega.fechaCreacion ?? "");
    const b = String(ultima.fechaCreacion ?? "");
    if (a !== b) {
      return a > b ? entrega : ultima;
    }
    return String(entrega.id ?? "") > String(ultima.id ?? "") ? entrega : ultima;
  }, null);
}

const ESTADOS_ENTREGA = Object.freeze({
  PENDIENTE: "En el depósito",
  EN_TRASLADO: "En camino",
  ENTREGADA: "Entregada",
  NO_RECIBIDA: "No recibida",
});

const textoEstadoEntrega = (estado) => ESTADOS_ENTREGA[estado] ?? estado ?? "—";

/**
 * Lo que muestra la página. No incluye datos de la persona donante: el número de donación no
 * es secreto y cualquiera puede consultarlo.
 */
export function vistaSeguimiento(donacion, entrega = null) {
  const estado = vistaEstado(donacion.estado);
  const enTraslado = donacion.estado === "EN_TRASLADO" && entrega?.estado === "EN_TRASLADO";
  return {
    id: donacion.id,
    estado: { codigo: donacion.estado, ...estado },
    descripcion: donacion.descripcion || donacion.subcategoriaNombre || "Donación",
    subcategoria: donacion.subcategoriaNombre ?? "—",
    entidad: donacion.entidadNombre ?? "Todavía sin asignar",
    cantidad: donacion.cantidadTotal ?? "—",
    fechaIngreso: fechaHora(donacion.fechaIngreso),
    pasos: pasosLinea(donacion.estado, { desdeDeposito: true }),
    entrega: entrega
      ? {
          camion: entrega.patenteCamion ?? "Todavía sin camión",
          estado: textoEstadoEntrega(entrega.estado),
          historial: (entrega.historial ?? []).map((evento) => ({
            estado: textoEstadoEntrega(evento.estado),
            fecha: fechaHora(evento.fecha),
            motivo: evento.motivo ?? null,
          })),
        }
      : null,
    // El mapa solo tiene sentido mientras el camión lleva la donación.
    mapa: enTraslado ? { entregaId: entrega.id, patente: entrega.patenteCamion } : null,
  };
}

/** JSON que consume public/js/seguimiento-mapa.js. */
export function vistaUbicacion(ubicacion, ahora = Date.now()) {
  const latitud = Number(ubicacion?.latitud);
  const longitud = Number(ubicacion?.longitud);
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || ubicacion?.latitud == null) {
    return { disponible: false, patente: ubicacion?.patente ?? null };
  }
  return {
    disponible: true,
    patente: ubicacion.patente,
    latitud,
    longitud,
    actualizado: fechaRelativa(ubicacion.ultimaActualizacion, ahora),
  };
}
