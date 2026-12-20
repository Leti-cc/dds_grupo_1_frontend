import { Router } from "express";
import { ROLE_ALIASES, userHasRole } from "../middleware/auth.js";
import { leerPagina } from "../src/lib/asignaciones-validacion.js";
import { conParametros, vistaPaginacion } from "../src/lib/asignaciones-vista.js";
import { field, loadSection, readArray } from "../src/lib/page-data.js";
import { authService } from "../src/services/auth-service.js";
import { donatrackService } from "../src/services/donatrack-service.js";

const router = Router();
const PERIODO_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;
const NOTIFICACIONES_POR_PAGINA = 10;
const ANCLA_HISTORIAL = "#historial-notificaciones";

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

/** Links anterior/siguiente del historial: vuelven a la sección del historial. */
export function paginacionNotificaciones(paginaDTO) {
  const paginacion = vistaPaginacion(paginaDTO, "/administracion");
  if (!paginacion) return null;
  return {
    ...paginacion,
    anterior: paginacion.anterior && `${paginacion.anterior}${ANCLA_HISTORIAL}`,
    siguiente: paginacion.siguiente && `${paginacion.siguiente}${ANCLA_HISTORIAL}`,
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

  // Página del historial fuera de rango (por ejemplo, un link viejo): a la última válida.
  const ultimaPagina = Math.max(notifications.data?.totalPaginas ?? 0, 1);
  if (paginaNotificaciones > ultimaPagina) {
    return {
      redirect: `${conParametros(req.originalUrl, { page: ultimaPagina > 1 ? ultimaPagina : null })}${ANCLA_HISTORIAL}`,
    };
  }

  return {
    trucks: trucks.data ?? [],
    notifications: notifications.data?.contenido ?? [],
    paginacionNotificaciones: notifications.data ? paginacionNotificaciones(notifications.data) : null,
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
