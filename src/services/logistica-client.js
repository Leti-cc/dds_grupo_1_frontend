import { ApiError, apiRequest, esLimiteExcedido } from "./api-client.js";

export const MENSAJE_NO_DISPONIBLE = "El servicio de logística no está disponible en este momento";

/**
 * Llama a la API de logística y traduce cualquier error a un mensajeUsuario apto para la pantalla.
 * El detalle técnico (JSON de Spring, stack) queda en el log del servidor, lo escribe apiRequest.
 *
 * @param mensajes texto por defecto de la acción, o { default, [status]: texto }.
 */
async function llamar(req, path, opciones, mensajes) {
  try {
    return await apiRequest(req, "logistica", `/api/logistica${path}`, opciones);
  } catch (error) {
    if (error instanceof ApiError) {
      const porStatus = typeof mensajes === "string" ? { default: mensajes } : mensajes;
      if (error.status === 0) {
        error.mensajeUsuario = MENSAJE_NO_DISPONIBLE;
      } else if (!esLimiteExcedido(error)) {
        // El 429 ya trae su mensaje ("Demasiadas solicitudes. Esperá N segundos...") desde api-client.js.
        error.mensajeUsuario = porStatus[error.status] ?? porStatus.default;
      }
    }
    throw error;
  }
}

/**
 * Traduce un error de GraphQL a status y texto para la pantalla. Spring GraphQL clasifica cada
 * error (extensions.classification); los INTERNAL_ERROR traen un texto técnico ("INTERNAL_ERROR
 * for <id>") que nunca se muestra: se usa el mensaje de la acción.
 */
export function errorGraphQL(error, mensajeFallback) {
  const clasificacion = error?.extensions?.classification;
  const mensaje = typeof error?.message === "string" ? error.message.trim() : "";
  const tecnico = !mensaje || /^INTERNAL_ERROR\b/i.test(mensaje) || clasificacion === "INTERNAL_ERROR";
  const status = { NOT_FOUND: 404, BAD_REQUEST: 422, FORBIDDEN: 403, UNAUTHORIZED: 401 }[clasificacion]
    ?? (tecnico ? 500 : 422);
  return { status, mensajeUsuario: tecnico ? mensajeFallback : mensaje };
}

async function consultarGraphQL(req, nombreOperacion, query, variables, mensajeFallback) {
  try {
    const respuesta = await apiRequest(req, "logistica", "/graphql", {
      method: "POST",
      body: { query, variables },
    });
    const primerError = respuesta?.errors?.[0];
    if (primerError) {
      const { status, mensajeUsuario } = errorGraphQL(primerError, mensajeFallback);
      const error = new ApiError(primerError.message || mensajeFallback, { status, data: respuesta.errors, mensajeUsuario });
      error.desdeGraphQL = true; // ya trae su mensaje para la pantalla
      throw error;
    }
    if (!respuesta?.data || respuesta.data[nombreOperacion] === undefined) {
      throw new ApiError(mensajeFallback, {
        status: 200,
        data: respuesta,
        mensajeUsuario: mensajeFallback,
      });
    }
    return respuesta.data[nombreOperacion];
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) {
        error.mensajeUsuario = MENSAJE_NO_DISPONIBLE;
      } else if (!esLimiteExcedido(error) && !error.desdeGraphQL) {
        error.mensajeUsuario = mensajeFallback;
      }
    }
    throw error;
  }
}

async function consultarConFallback(req, nombreOperacion, query, variables, mensajeFallback, consultaRest) {
  try {
    return await consultarGraphQL(req, nombreOperacion, query, variables, mensajeFallback);
  } catch (error) {
    const puedeUsarRest =
      error instanceof ApiError
      && (error.status === 0 || error.status === 200 || error.status === 401 || error.status === 403 || error.status === 404);
    if (!puedeUsarRest) {
      throw error;
    }
    return consultaRest();
  }
}

/** Conexión rechazada o timeout: el backend ni siquiera respondió. */
export function esServicioNoDisponible(error) {
  return error instanceof ApiError && error.status === 0;
}

const segmento = (valor) => encodeURIComponent(valor);

export function listarCamiones(req) {
  return consultarConFallback(
    req,
    "camiones",
    `query Camiones {
      camiones {
        patente
        capacidadVolumen
        altura
        capacidadCarga
        activo
        latitud
        longitud
        ultimaActualizacionUbicacion
        rutaActiva { id patenteCamion fechaHoraInicio }
      }
    }`,
    {},
    "No se pudo cargar la lista de camiones.",
    () => llamar(req, "/camiones", {}, "No se pudo cargar la lista de camiones."),
  );
}

export function crearCamion(req, camion) {
  return llamar(req, "/camiones", { method: "POST", body: camion }, {
    500: "Ya existe un camión con esa patente",
    default: `No se pudo registrar el camión ${camion.patente}.`,
  });
}

export function modificarCamion(req, patente, camion) {
  return llamar(
    req,
    `/camiones/${segmento(patente)}`,
    { method: "PUT", body: camion },
    `No se pudo modificar el camión ${patente}.`,
  );
}

/**
 * Se puede dar de baja aunque esté en trayecto: el backend marca sus entregas en camino como
 * no recibidas con el motivo, que llega en la notificación a la entidad y al donante.
 */
export function darDeBajaCamion(req, patente, motivo) {
  const consulta = motivo ? `?${new URLSearchParams({ motivo })}` : "";
  return llamar(req, `/camiones/${segmento(patente)}${consulta}`, { method: "DELETE" }, `No se pudo dar de baja el camión ${patente}.`);
}

export function obtenerRutaActiva(req, patente) {
  return llamar(
    req,
    `/camiones/${segmento(patente)}/ruta-activa`,
    {},
    `No se pudo consultar la ruta activa del camión ${patente}.`,
  );
}

export function iniciarRuta(req, patente) {
  return llamar(
    req,
    `/camiones/${segmento(patente)}/ruta-activa`,
    { method: "PATCH", body: { estado: "EN_CURSO" } },
    `No se pudo iniciar la ruta del camión ${patente}.`,
  );
}

export function listarRutasActivas(req) {
  return llamar(req, "/rutas-activas", {}, "No se pudieron cargar las rutas activas.");
}

export function listarEntregas(req, estado) {
  const filtro = estado ? { estado } : null;
  return consultarConFallback(
    req,
    "entregas",
    `query Entregas($filtro: FiltroEntregaInput) {
      entregas(filtro: $filtro) {
        id
        donacionId
        direccionDestino
        estado
        ordenVisita
        fotoComprobanteUrl
        motivoNoRecibida
        patenteCamion
      }
    }`,
    { filtro },
    "No se pudieron cargar las entregas.",
    () => {
      const query = estado ? `?estado=${encodeURIComponent(estado)}` : "";
      return llamar(req, `/entregas${query}`, {}, "No se pudieron cargar las entregas.");
    },
  );
}

export function obtenerEntrega(req, id) {
  return consultarConFallback(
    req,
    "entrega",
    `query Entrega($id: ID!) {
      entrega(id: $id) {
        id
        donacionId
        direccionDestino
        estado
        ordenVisita
        fotoComprobanteUrl
        motivoNoRecibida
        patenteCamion
      }
    }`,
    { id: String(id) },
    "No se pudo cargar la entrega.",
    () => llamar(req, `/entregas/${segmento(id)}`, {}, { 404: "No existe esa entrega.", default: "No se pudo cargar la entrega." }),
  );
}

export function solicitarPlanificacion(req) {
  return llamar(
    req,
    "/planificaciones",
    { method: "POST" },
    "No se pudo enviar la solicitud de planificación.",
  );
}

/** Solo para la demo: hace de optimizador externo llamando al webhook POST /rutas. */
export function simularRespuestaPlanificador(req, rutas) {
  return llamar(
    req,
    "/rutas",
    { method: "POST", body: rutas },
    "No se pudo simular la respuesta del optimizador.",
  );
}

export function cambiarEstadoEntrega(req, id, {nuevoEstado, fotoUrl, motivo}) {

  const parametros = new URLSearchParams({ nuevoEstado });
  if (fotoUrl) parametros.set("fotoUrl", fotoUrl);
  if (motivo) parametros.set("motivo", motivo);
  return llamar(req, `/entregas/${segmento(id)}/estado?${parametros}`, {method: "PUT"}, {

    400: "La entrega ya no puede cambiar a ese estado.",
    default: "No se pudo registrar la recepción.",

  });
}

export async function entregaEnTrasladoDeDonacion(req, donacionId) {
  
  const entregas = await listarEntregas(req, "EN_TRASLADO");

  const propias = (Array.isArray(entregas) ? entregas : []).filter(

    (entrega) => String(entrega.donacionId) === String(donacionId),

  );
  
  return propias.at(-1) ?? null;
}

/* ---------- Seguimiento público ---------- */

/**
 * Entregas de una donación, con historial y fecha de creación (por REST: el tipo GraphQL no trae
 * el historial). Es un GET público: lo usa /seguimiento sin sesión.
 */
export function entregasDeDonacion(req, donacionId) {
  return llamar(
    req,
    `/entregas?donacionId=${encodeURIComponent(donacionId)}`,
    {},
    "No se pudo consultar el recorrido de la donación.",
  );
}

/** Ubicación del camión que lleva la entrega; 404 si la entrega no está en traslado. */
export function ubicacionCamionDeEntrega(req, entregaId) {
  return llamar(
    req,
    `/entregas/${segmento(entregaId)}/ubicacion-camion`,
    {},
    { 404: "El camión ya no está en camino.", default: "No se pudo consultar la ubicación del camión." },
  );
}

/** Simulador de la demo: ubica un camión en un punto del mapa (PUT /camiones/{patente}/ubicacion). */
export function actualizarUbicacion(req, patente, { latitud, longitud }) {
  return llamar(
    req,
    `/camiones/${segmento(patente)}/ubicacion`,
    { method: "PUT", body: { latitud, longitud } },
    { 404: "El camión ya no existe.", default: "No se pudo mover el camión." },
  );
}
