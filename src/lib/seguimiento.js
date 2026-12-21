// Seguimiento público por código de seguimiento (el que llega en los mails de DonaTrack y figura
// en el detalle de la donación). Es aleatorio: con el número de donación ya no se puede consultar,
// así nadie ve donaciones ajenas probando números.
// Funciones puras: la ruta /seguimiento solo pide los datos y las vistas no calculan nada.

import { pasosLinea, vistaEstado } from "./asignaciones-vista.js";
import { fechaCorta, fechaHora, fechaRelativa } from "./logistica-format.js";

/** Mismo alfabeto que CodigoSeguimiento del backend: sin 0/O ni 1/I/L. */
const CODIGO_VALIDO = /^[A-HJKMNP-Z2-9]{10}$/;

export const TEXTO_CODIGO_INVALIDO =
  "El código de seguimiento tiene 10 letras y números (por ejemplo, K7Q2M9XD4P).";
export const TEXTO_NUMERO_OBSOLETO =
  "Ahora el seguimiento se hace con el código de seguimiento, no con el número de donación. Lo encontrás en el mail o en el detalle de tu donación.";
export const TEXTO_CODIGO_AJENO = "Ese código no corresponde a ninguna de tus donaciones.";
export const TEXTO_CODIGO_AJENO_ENTIDAD = "Ese código no corresponde a ninguna donación asignada a tu entidad.";

/**
 * Una entidad con sesión solo sigue las donaciones que tiene asignadas (entidad destino).
 * entidadSesion: { entidadId } si quien consulta es una entidad, null si es visitante, donante o
 * admin (sin restricción acá; la del donante se resuelve con su lista de donaciones).
 * Devuelve el texto del error, o null si puede ver la donación.
 */
export function errorSeguimientoEntidad(entidadSesion, donacion) {
  if (!entidadSesion) {
    return null;
  }
  const propia = entidadSesion.entidadId != null && Number(donacion?.entidadId) === Number(entidadSesion.entidadId);
  return propia ? null : TEXTO_CODIGO_AJENO_ENTIDAD;
}

/**
 * Valida lo que escribió la persona: acepta minúsculas, espacios y guiones. Devuelve { codigo } o
 * { error, texto }; vacío no es error. Un número solo (el link viejo ?id=12) tiene su propio aviso.
 */
export function leerCodigoSeguimiento(valor) {
  const original = String(valor ?? "").trim();
  if (!original) {
    return { codigo: null };
  }
  const codigo = original.replace(/[\s-]/g, "").toUpperCase();
  if (/^#?\d+$/.test(codigo)) {
    return { error: TEXTO_NUMERO_OBSOLETO, texto: original };
  }
  if (!CODIGO_VALIDO.test(codigo)) {
    return { error: TEXTO_CODIGO_INVALIDO, texto: original };
  }
  return { codigo };
}

export const textoCodigoInexistente = (codigo) => `No existe una donación con el código ${codigo}.`;

/**
 * Mensaje para la persona cuando falla la consulta de la donación. Nunca se muestra el texto
 * técnico del backend (por ejemplo "Internal Server Error"): cada caso tiene su explicación.
 */
export function mensajeErrorSeguimiento(error, codigo) {
  const status = error?.status;
  if (status === 404) return textoCodigoInexistente(codigo);
  if (status === 400) return TEXTO_CODIGO_INVALIDO;
  if (status === 429) {
    return error.mensajeUsuario ?? "Hiciste muchas consultas seguidas. Esperá un momento y volvé a intentar.";
  }
  if (status === 0 || status === undefined) {
    return "El seguimiento no está disponible en este momento. Probá de nuevo en unos minutos.";
  }
  return "No pudimos consultar la donación en este momento. Probá de nuevo en unos minutos.";
}

/** Estados en los que la donación todavía no terminó su recorrido. */
const ESTADOS_EN_CURSO = new Set(["EN_DEPOSITO", "ASIGNACION_REALIZADA", "LISTA_PARA_ENTREGAR", "EN_TRASLADO"]);

/**
 * Las donaciones de la persona donante que todavía se pueden seguir, para la pestaña Seguimiento
 * con sesión iniciada. Llegan ordenadas de la más reciente a la más antigua (listarDonaciones).
 */
export function vistaMisDonacionesSeguimiento(donaciones) {
  return (Array.isArray(donaciones) ? donaciones : [])
    .filter((donacion) => ESTADOS_EN_CURSO.has(donacion.estado) && donacion.codigoSeguimiento)
    .map((donacion) => ({
      codigo: donacion.codigoSeguimiento,
      descripcion: donacion.descripcion || donacion.subcategoriaNombre || "Donación",
      fechaIngreso: fechaCorta(donacion.fechaIngreso),
      estado: vistaEstado(donacion.estado),
      href: `/seguimiento?codigo=${encodeURIComponent(donacion.codigoSeguimiento)}`,
    }));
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
    codigo: donacion.codigoSeguimiento ?? null,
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
