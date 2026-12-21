import { Router } from "express";
import { ROLE_ALIASES, userHasRole } from "../middleware/auth.js";
import { leerId, leerPagina } from "../src/lib/asignaciones-validacion.js";
import {
  conParametros,
  resolverPaginaPedida,
  textoCantidadDonaciones,
  urlPaginaCorregida,
  vistaPaginacion,
} from "../src/lib/asignaciones-vista.js";
import { filtrarDonaciones } from "../src/lib/donante-filtros.js";
import {
  errorSeguimientoEntidad,
  leerCodigoSeguimiento,
  mensajeErrorSeguimiento,
  TEXTO_CODIGO_AJENO,
  ultimaEntrega,
  vistaMisDonacionesSeguimiento,
  vistaSeguimiento,
  vistaUbicacion,
} from "../src/lib/seguimiento.js";
import { ApiError } from "../src/services/api-client.js";
import { listarDonaciones, obtenerEstadisticasPublicas, obtenerSeguimiento } from "../src/services/asignaciones-client.js";
import * as logistica from "../src/services/logistica-client.js";

const router = Router();

/** Promedio supuesto de personas a las que llega una donación (para estimar "Personas alcanzadas"). */
export const PERSONAS_POR_DONACION = 15;

/**
 * Indicadores de la landing: donaciones y entidades salen de Donaciones (null si no respondió);
 * personas alcanzadas es una estimación (donaciones × PERSONAS_POR_DONACION); alimentos y ropa
 * siguen siendo de ejemplo.
 */
export function statsDeLaLanding(ejemplo, reales) {
  const numero = (valor) => (Number.isFinite(valor) ? valor : null);
  const donaciones = numero(reales?.donacionesRealizadas);
  return {
    ...ejemplo,
    donations: donaciones,
    entities: numero(reales?.entidadesBeneficiadas),
    people: donaciones === null ? null : donaciones * PERSONAS_POR_DONACION,
  };
}

const visitorData = {
  // donations, entities y people se calculan en /inicio/datos.
  stats: { donations: null, entities: null, people: null, food: 24800, clothes: 1250 },
  deliveries: [
    { id: "demo-1", name: "Comedor Esperanza", description: "Alimentos no perecederos", date: "2026-05-12T15:00:00", displayDate: "12/05/2026", quantity: 24, donor: "Ana Pérez", photo: "/images/visitante/donacion2.jpeg", type: "food", lat: -34.5895, lng: -58.3997 },
    { id: "demo-2", name: "Hogar Los Peques", description: "Ropa de abrigo", date: "2026-05-10T11:30:00", displayDate: "10/05/2026", quantity: 32, donor: "Red de donantes", photo: "/images/visitante/donacion4.jpeg", type: "clothes", lat: -34.6083, lng: -58.4216 },
    { id: "demo-3", name: "Escuela Rural N°10", description: "Mobiliario escolar", date: "2026-05-08T10:15:00", displayDate: "08/05/2026", quantity: 12, donor: "Empresa colaboradora", photo: "/images/visitante/entrega-caja.png", type: "entity", lat: -34.6192, lng: -58.4414 },
    { id: "demo-4", name: "Centro Comunitario Belgrano", description: "Alimentos no perecederos", date: "2026-05-07T14:20:00", displayDate: "07/05/2026", quantity: 18, donor: "Red de donantes", photo: "/images/visitante/donacion3.jpeg", type: "food", lat: -34.5627, lng: -58.4551 },
    { id: "demo-5", name: "Hogar Saavedra", description: "Ropa de abrigo", date: "2026-05-07T10:00:00", displayDate: "07/05/2026", quantity: 26, donor: "Ana Pérez", photo: "/images/visitante/donacion9.jpeg", type: "clothes", lat: -34.5536, lng: -58.4927 },
    { id: "demo-6", name: "Comedor Villa Urquiza", description: "Alimentos no perecederos", date: "2026-05-06T12:45:00", displayDate: "06/05/2026", quantity: 40, donor: "Empresa colaboradora", photo: "/images/visitante/donacion5.jpeg", type: "food", lat: -34.5735, lng: -58.4881 },
    { id: "demo-7", name: "Espacio Comunitario Flores", description: "Mobiliario escolar", date: "2026-05-06T09:30:00", displayDate: "06/05/2026", quantity: 14, donor: "Red de donantes", photo: "/images/visitante/entrega-caja.png", type: "entity", lat: -34.6317, lng: -58.4633 },
    { id: "demo-8", name: "Comedor Barracas", description: "Alimentos no perecederos", date: "2026-05-05T13:15:00", displayDate: "05/05/2026", quantity: 35, donor: "Ana Pérez", photo: "/images/visitante/donacion8.jpeg", type: "food", lat: -34.6443, lng: -58.3824 },
    { id: "demo-9", name: "Hogar La Boca", description: "Ropa de abrigo", date: "2026-05-04T16:00:00", displayDate: "04/05/2026", quantity: 21, donor: "Empresa colaboradora", photo: "/images/visitante/ropa.png", type: "clothes", lat: -34.6359, lng: -58.3636 },
    { id: "demo-10", name: "Centro Solidario San Telmo", description: "Alimentos no perecederos", date: "2026-05-04T11:10:00", displayDate: "04/05/2026", quantity: 28, donor: "Red de donantes", photo: "/images/visitante/alimentos.png", type: "food", lat: -34.6191, lng: -58.3731 },
    { id: "demo-11", name: "Comedor Mataderos", description: "Alimentos no perecederos", date: "2026-05-03T14:40:00", displayDate: "03/05/2026", quantity: 31, donor: "Ana Pérez", photo: "/images/visitante/alimentos.png", type: "food", lat: -34.6587, lng: -58.5032 },
    { id: "demo-12", name: "Hogar Villa Lugano", description: "Ropa de abrigo", date: "2026-05-02T10:25:00", displayDate: "02/05/2026", quantity: 17, donor: "Red de donantes", photo: "/images/visitante/ropa.png", type: "clothes", lat: -34.6735, lng: -58.4775 },
  ],
};

/**
 * El seguimiento es público: consulta sin el token de la sesión. Así una persona donante ve
 * lo mismo que un visitante, y un token vencido (o de otro emisor) no hace fallar la consulta.
 * Se conserva la IP para el rate limiting por visitante.
 */
const solicitudPublica = (req) => ({ ip: req.ip });

/** Id de la persona donante con sesión iniciada, o null (visitante, entidad, admin). */
function donanteConSesion(req) {
  const user = req.session?.user;
  return user && userHasRole(user, ROLE_ALIASES.DONANTE) ? leerId(user.donanteId) : null;
}

/**
 * Entidad beneficiaria con sesión: { entidadId } (null si la cuenta no tiene entidad asociada), o
 * null si quien consulta no es una entidad. El admin no tiene restricción.
 */
function entidadConSesion(req) {
  const user = req.session?.user;
  if (!user || userHasRole(user, ROLE_ALIASES.ADMIN) || !userHasRole(user, ROLE_ALIASES.ENTIDAD)) {
    return null;
  }
  return { entidadId: leerId(user.entidadId) };
}

/**
 * Donaciones en curso de la persona donante con sesión, para listarlas en la pestaña Seguimiento.
 * Se piden con su token; si falla, la página sigue funcionando con el buscador.
 */
async function cargarMisDonaciones(req, donanteId) {
  try {
    const todas = await listarDonaciones(req);
    return { donaciones: filtrarDonaciones(todas, { donanteId }) };
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("[seguimiento] Error inesperado:", error);
    return { donaciones: null, error: "No pudimos cargar tus donaciones. Igual podés buscar por código." };
  }
}

/** "Tus donaciones en curso" en Seguimiento: de a 5, para que el buscador siga a la vista. */
export const SEGUIMIENTO_POR_PAGINA = 5;
const PARAMETRO_PAGINA_SEGUIMIENTO = "pagina";
const ANCLA_MIS_SEGUIMIENTOS = "#mis-seguimientos-titulo";

/**
 * Página pedida de las donaciones en curso. Si no existe devuelve { corregida } para redirigir
 * (con un aviso si la escribió la persona en "Ir a la página"). El código consultado se conserva
 * en los links del paginado, y la página actual, en los links "Seguir".
 */
export function paginarMisSeguimientos(query, lista, codigo) {
  const totalPaginas = Math.max(Math.ceil(lista.length / SEGUIMIENTO_POR_PAGINA), 1);
  const corregida = resolverPaginaPedida(query, totalPaginas, PARAMETRO_PAGINA_SEGUIMIENTO);
  if (corregida) return { corregida };
  const pagina = Math.min(leerPagina(query?.[PARAMETRO_PAGINA_SEGUIMIENTO]), totalPaginas);
  const paginaEnUrl = pagina > 1 ? pagina : null;
  return {
    misDonaciones: lista
      .slice((pagina - 1) * SEGUIMIENTO_POR_PAGINA, pagina * SEGUIMIENTO_POR_PAGINA)
      .map((item) => ({ ...item, href: conParametros(item.href, { [PARAMETRO_PAGINA_SEGUIMIENTO]: paginaEnUrl }) })),
    totalMisDonaciones: lista.length > SEGUIMIENTO_POR_PAGINA ? textoCantidadDonaciones(lista.length) : null,
    paginacionMisDonaciones: vistaPaginacion(
      { pagina: pagina - 1, totalPaginas },
      conParametros("/seguimiento", { codigo: codigo || null }),
      { parametro: PARAMETRO_PAGINA_SEGUIMIENTO, ancla: ANCLA_MIS_SEGUIMIENTOS },
    ),
  };
}

/**
 * Seguimiento por código: el estado sale de Donaciones (es la fuente de verdad) y el camión y el
 * historial con fechas, de la entrega en Logística (que la conoce por el id de la donación). Si
 * Logística no responde, se muestra igual el estado de la donación.
 *
 * Con sesión de donante, además se listan sus donaciones y solo se aceptan sus propios códigos.
 * Con sesión de entidad, solo los de las donaciones que tiene asignadas. Sin sesión o como admin,
 * cualquier código.
 */
async function loadTrackingPage(req) {
  // ?id= es el link de los mails viejos: se avisa que ahora hace falta el código.
  const entrada = leerCodigoSeguimiento(req.query.codigo ?? req.query.id);
  const donanteId = donanteConSesion(req);
  const mias = donanteId ? await cargarMisDonaciones(req, donanteId) : null;
  const paginado = paginarMisSeguimientos(
    req.query,
    mias?.donaciones ? vistaMisDonacionesSeguimiento(mias.donaciones) : [],
    entrada.codigo,
  );
  if (paginado.corregida) return { corregida: paginado.corregida };
  const base = {
    esDonante: Boolean(donanteId),
    ...paginado,
    errorMisDonaciones: mias?.error,
  };

  if (entrada.error) {
    return { ...base, queryCodigo: entrada.texto, error: entrada.error };
  }
  if (!entrada.codigo) {
    return { ...base, queryCodigo: "" };
  }
  if (mias?.donaciones && !mias.donaciones.some((donacion) => donacion.codigoSeguimiento === entrada.codigo)) {
    return { ...base, queryCodigo: entrada.codigo, error: TEXTO_CODIGO_AJENO };
  }

  let donacion;
  try {
    donacion = await obtenerSeguimiento(solicitudPublica(req), entrada.codigo);
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("[seguimiento] Error inesperado:", error);
    return { ...base, queryCodigo: entrada.codigo, error: mensajeErrorSeguimiento(error, entrada.codigo) };
  }
  const ajenaEntidad = errorSeguimientoEntidad(entidadConSesion(req), donacion);
  if (ajenaEntidad) {
    return { ...base, queryCodigo: entrada.codigo, error: ajenaEntidad };
  }

  let entrega = null;
  let avisoLogistica = null;
  try {
    entrega = ultimaEntrega(await logistica.entregasDeDonacion(solicitudPublica(req), donacion.id));
  } catch {
    avisoLogistica = "No pudimos consultar el recorrido del camión; el estado de la donación está actualizado.";
  }
  return { ...base, queryCodigo: entrada.codigo, seguimiento: vistaSeguimiento(donacion, entrega), avisoLogistica };
}

router.get("/", async (req, res) => {
  res.render("public", { title: "Inicio", leaflet: true, publicPage: true });
});

/**
 * Datos de la landing. "Donaciones realizadas" y "Entidades beneficiadas" son reales (últimos 30
 * días, de servicio-donaciones); el resto de los indicadores y las entregas del mapa siguen
 * siendo de ejemplo. Si Donaciones no responde, esos dos quedan en null ("Sin datos") en vez de
 * mostrar un número inventado.
 */
router.get("/inicio/datos", async (req, res) => {
  const reales = await obtenerEstadisticasPublicas(solicitudPublica(req)).catch((error) => {
    if (!(error instanceof ApiError)) console.error("[inicio] Error inesperado:", error);
    return null;
  });
  res.json({ ...visitorData, stats: statsDeLaLanding(visitorData.stats, reales) });
});

router.get("/galeria", async (req, res) => {
  const destinationsByPhoto = ["demo-7", "demo-1", "demo-4", "demo-2", "demo-6", "demo-8", "demo-3", "demo-10", "demo-5"];
  const photos = destinationsByPhoto.map((id, index) => {
    const delivery = visitorData.deliveries.find((item) => item.id === id);
    return {
      id: delivery.id,
      destination: delivery.name,
      description: delivery.description,
      date: delivery.displayDate,
      photo: `/images/visitante/donacion${index + 1}.jpeg`,
    };
  });
  res.render("gallery", { title: "Fotos de entregas", publicPage: true, photos });
});

router.get("/entregas/:id", (req, res) => {
  const delivery = visitorData.deliveries.find((item) => item.id === req.params.id);
  if (!delivery) return res.redirect("/");
  res.render("visitor-delivery", { title: delivery.name, publicPage: true, delivery });
});

// Todos los links informativos (pie de página, login) llevan acá hasta que haya contenido real.
router.get("/en-construccion", (req, res) => res.render("en-construccion", { title: "Página en construcción", publicPage: true }));
router.get("/legal", (req, res) => res.redirect(301, "/en-construccion"));

// Compatibilidad con la ruta de la SPA anterior.
router.get("/inicio", (req, res) => res.redirect(301, "/"));

router.get("/seguimiento", async (req, res) => {
  const datos = await loadTrackingPage(req);
  if (datos.corregida) {
    if (datos.corregida.error) req.flash({ type: "error", toast: datos.corregida.error });
    return res.redirect(urlPaginaCorregida(req.originalUrl, PARAMETRO_PAGINA_SEGUIMIENTO, datos.corregida.pagina, ANCLA_MIS_SEGUIMIENTOS));
  }
  return res.render("tracking", {
    title: "Seguimiento",
    publicPage: true,
    leaflet: Boolean(datos.seguimiento?.mapa),
    ...datos,
  });
});

// Posición del camión para el mapa del seguimiento (la pide public/js/seguimiento-mapa.js cada 30 s).
router.get("/seguimiento/ubicacion", async (req, res) => {
  const entrada = leerCodigoSeguimiento(req.query.codigo);
  if (!entrada.codigo) {
    return res.status(400).json({ mensaje: entrada.error ?? "Falta el código de seguimiento." });
  }
  try {
    // Se resuelve el código en cada consulta: Logística conoce la donación por su id.
    const donacion = await obtenerSeguimiento(solicitudPublica(req), entrada.codigo);
    const ajenaEntidad = errorSeguimientoEntidad(entidadConSesion(req), donacion);
    if (ajenaEntidad) {
      return res.status(403).json({ disponible: false, mensaje: ajenaEntidad });
    }
    const entrega = ultimaEntrega(await logistica.entregasDeDonacion(solicitudPublica(req), donacion.id));
    if (entrega?.estado !== "EN_TRASLADO") {
      return res.json({ disponible: false, enCamino: false });
    }
    const ubicacion = await logistica.ubicacionCamionDeEntrega(solicitudPublica(req), entrega.id);
    return res.json({ enCamino: true, ...vistaUbicacion(ubicacion) });
  } catch (error) {
    const status = error instanceof ApiError && error.status === 404 ? 200 : 502;
    return res.status(status).json({
      disponible: false,
      enCamino: status === 200 ? false : undefined,
      mensaje: error.mensajeUsuario ?? "No se pudo consultar la ubicación del camión.",
    });
  }
});

export default router;
