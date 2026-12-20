import { Router } from "express";
import { ROLE_ALIASES, userHasRole } from "../middleware/auth.js";
import { leerPagina } from "../src/lib/asignaciones-validacion.js";
import {
  conParametros,
  paginarLista,
  resolverPaginaPedida,
  urlPaginaCorregida,
  vistaPaginacion,
} from "../src/lib/asignaciones-vista.js";
import { field, loadSection, readArray } from "../src/lib/page-data.js";
import { authService } from "../src/services/auth-service.js";
import { donatrackService } from "../src/services/donatrack-service.js";

const router = Router();
const PERIODO_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;
const NOTIFICACIONES_POR_PAGINA = 10;
const ANCLA_HISTORIAL = "#historial-notificaciones";
// La flota se pagina en el front (Logística devuelve todos los camiones) con su propio parámetro,
// para no mezclarse con el ?page= del historial en la misma pantalla.
const CAMIONES_POR_PAGINA = 10;
const PARAMETRO_FLOTA = "flota";
const ANCLA_FLOTA = "#flota-registrada";

function isAdminSession(session) {
  return Boolean(session) && userHasRole(session.user, ROLE_ALIASES.ADMIN);
}

/** La página del historial que manda el backend: { contenido, pagina, totalPaginas, ... }. */
export function leerPaginaNotificaciones(value) {
  if (!value || !Array.isArray(value.contenido)) {
    throw new Error("El historial de notificaciones no tiene el formato esperado.");
  }
  return value;
}

/**
 * Links anterior/siguiente e "Ir a la página" del historial: vuelven a la sección del historial.
 * urlBase conserva la página de la flota, que está en la misma pantalla.
 */
export function paginacionNotificaciones(paginaDTO, urlBase = "/administracion") {
  return vistaPaginacion(paginaDTO, conParametros(urlBase, { page: null, ir: null }), { ancla: ANCLA_HISTORIAL });
}

/** Página de la flota y su paginado. paginaPedida viene de ?flota= (desde 1). */
export function paginaFlota(camiones, paginaPedida, urlBase = "/administracion") {
  const { pagina, totalPaginas, items } = paginarLista(camiones, paginaPedida, CAMIONES_POR_PAGINA);
  return {
    camiones: items,
    totalPaginas,
    paginacion: vistaPaginacion(
      { pagina: pagina - 1, totalPaginas },
      conParametros(urlBase, { [PARAMETRO_FLOTA]: null, ir: null }),
      { parametro: PARAMETRO_FLOTA, ancla: ANCLA_FLOTA },
    ),
  };
}

async function loadAdminPage(req) {
  const session = authService.getSession(req);
  if (!isAdminSession(session)) {
    return {
      requiresAuth: true,
      authMessage: session
        ? "Tu cuenta no tiene permisos de administración."
        : "Iniciá sesión con un perfil de administración para consultar el panel.",
      trucks: [],
      notifications: [],
      metrics: { donations: "—", donors: "—", trucks: "—", pending: "—" },
    };
  }

  const paginaNotificaciones = leerPagina(req.query.page);
  const [donations, donors, trucks, pendingDeliveries, notifications] = await Promise.all([
    loadSection(
      () => donatrackService.getDonations(req),
      (value) => readArray(value, "donaciones"),
    ),
    loadSection(
      () => donatrackService.getDonors(req),
      (value) => readArray(value, "donantes"),
    ),
    loadSection(
      () => donatrackService.getTrucks(req),
      (value) => readArray(value, "camiones"),
    ),
    loadSection(
      () => donatrackService.getDeliveries(req, { estado: "PENDIENTE" }),
      (value) => readArray(value, "entregas pendientes"),
    ),
    loadSection(
      () => donatrackService.getNotifications(req, {
        page: paginaNotificaciones - 1,
        size: NOTIFICACIONES_POR_PAGINA,
      }),
      leerPaginaNotificaciones,
    ),
  ]);

  // Página inexistente: a la última válida (o a la 1). Si la escribió la persona en "Ir a la
  // página", además se avisa con un error; un link viejo se corrige sin avisar.
  if (notifications.data) {
    const corregida = resolverPaginaPedida(req.query, notifications.data.totalPaginas, "page");
    if (corregida) {
      return { redirect: urlPaginaCorregida(req.originalUrl, "page", corregida.pagina, ANCLA_HISTORIAL), error: corregida.error };
    }
  }
  const flota = paginaFlota(trucks.data ?? [], leerPagina(req.query[PARAMETRO_FLOTA]), req.originalUrl);
  const flotaCorregida = resolverPaginaPedida(req.query, flota.totalPaginas, PARAMETRO_FLOTA);
  if (flotaCorregida) {
    return {
      redirect: urlPaginaCorregida(req.originalUrl, PARAMETRO_FLOTA, flotaCorregida.pagina, ANCLA_FLOTA),
      error: flotaCorregida.error,
    };
  }

  return {
    trucks: flota.camiones,
    paginacionFlota: flota.paginacion,
    notifications: notifications.data?.contenido ?? [],
    paginacionNotificaciones: notifications.data ? paginacionNotificaciones(notifications.data, req.originalUrl) : null,
    metrics: {
      donations: donations.error ? "—" : donations.data.length,
      donors: donors.error ? "—" : donors.data.length,
      trucks: trucks.error ? "—" : trucks.data.filter((truck) => truck.activo).length,
      pending: pendingDeliveries.error ? "—" : pendingDeliveries.data.length,
    },
    errors: {
      donations: donations.error,
      donors: donors.error,
      trucks: trucks.error,
      deliveries: pendingDeliveries.error,
      notifications: notifications.error,
    },
  };
}

router.get("/administracion", async (req, res) => {
  const data = await loadAdminPage(req);
  if (data.redirect) {
    if (data.error) {
      req.flash({ type: "error", toast: data.error });
    }
    return res.redirect(data.redirect);
  }
  return res.render("admin", { title: "Panel", ...data });
});

/** Ranking mensual de donantes de Incentivos, con selector de período. */
async function loadRankingsPage(req) {
  const requestedPeriod = field(req.query, "periodo");
  const rankingPeriod = PERIODO_VALIDO.test(requestedPeriod) ? requestedPeriod : "ultimo";
  const [rankingPeriods, ranking] = await Promise.all([
    loadSection(
      () => donatrackService.getRankingPeriods(req),
      (value) => readArray(value, "períodos de ranking"),
    ),
    loadSection(() => donatrackService.getDonorRanking(req, rankingPeriod)),
  ]);
  return {
    ranking: ranking.data ?? null,
    rankingPeriod,
    rankingPeriods: rankingPeriods.data ?? [],
    errors: { rankingPeriods: rankingPeriods.error, ranking: ranking.error },
  };
}

router.get("/admin/rankings", async (req, res) => {
  res.render("admin/rankings", { title: "Rankings", ...(await loadRankingsPage(req)) });
});

export default router;
