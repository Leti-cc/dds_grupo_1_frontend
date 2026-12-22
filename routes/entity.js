import { Router } from "express";
import { ROLE_ALIASES, userHasRole } from "../middleware/auth.js";
import { leerId } from "../src/lib/asignaciones-validacion.js";
import { urlPaginaCorregida, vistaDonacion } from "../src/lib/asignaciones-vista.js";
import {
  ANCLA_NECESIDADES,
  PARAMETRO_PAGINA_NECESIDADES,
  urlVueltaNecesidades,
  vistaNecesidades,
} from "../src/lib/necesidades-vista.js";
import { field, formErrorStatus, loadSection, readArray } from "../src/lib/page-data.js";
import * as donaciones from "../src/services/asignaciones-client.js";
import { authService } from "../src/services/auth-service.js";
import { donatrackService } from "../src/services/donatrack-service.js";

const router = Router();

const TEXTO_SIN_ENTIDAD = "Tu cuenta no está asociada a una entidad. Contactá a la administración.";

function isEntitySession(session) {
  return Boolean(session) && userHasRole(session.user, ROLE_ALIASES.ENTIDAD);
}

/** Entidad de la sesión: la única que puede ver y gestionar. Nunca sale de la URL ni del formulario. */
function entidadDeLaSesion(session) {
  return leerId(session?.user?.entidadId);
}

const ESTADOS_EN_CURSO = ["LISTA_PARA_ENTREGAR", "EN_TRASLADO"];
const MAXIMO_EN_CURSO = 5;

/** Donaciones de la entidad que están por salir o en camino. */
async function cargarEntregasEnCurso(req, entityId) {
  try {
    const pagina = await donaciones.listarDonacionesDeEntidad(req, entityId, { estados: ESTADOS_EN_CURSO, size: MAXIMO_EN_CURSO });
    return {
      entregasEnCurso: (pagina?.contenido ?? []).map((donacion) => vistaDonacion(donacion)),
      totalEnCurso: pagina?.totalElementos ?? 0,
    };
  } catch (error) {
    if (!error.mensajeUsuario) console.error("[entidad] Error inesperado:", error);
    return { entregasEnCurso: [], totalEnCurso: "—", errorEnCurso: "No se pudieron cargar las entregas en curso." };
  }
}

async function loadEntityPage(req) {
  const session = authService.getSession(req);
  if (!isEntitySession(session)) {
    return {
      entityId: "",
      requiresAuth: true,
      authMessage: session
        ? "Tu cuenta no tiene el perfil de entidad beneficiaria."
        : "Iniciá sesión como entidad para consultar sus necesidades.",
    };
  }
  const entityId = entidadDeLaSesion(session);
  if (!entityId) {
    return { entityId: "", sinEntidad: true };
  }

  const [needs, entities, subcategories, enCurso] = await Promise.all([
    loadSection(
      () => donatrackService.getNeeds(req, { entidadId: entityId }),
      (value) => readArray(value, "necesidades"),
    ),
    loadSection(
      () => donatrackService.getEntities(req),
      (value) => readArray(value, "entidades"),
    ),
    loadSection(
      () => donatrackService.getSubcategories(req),
      (value) => readArray(value, "subcategorías"),
    ),
    cargarEntregasEnCurso(req, entityId),
  ]);
  const entity = entities.data?.find((item) => Number(item.id) === entityId);
  const vistaNeeds = vistaNecesidades(needs.data ?? [], req.query);
  if (vistaNeeds.corregida) {
    return { corregida: vistaNeeds.corregida };
  }
  return {
    ...enCurso,
    entityId,
    entityName: entity?.razonSocial ?? `Entidad #${entityId}`,
    entityAddress: entity?.direccion ?? "Dirección no informada",
    needs: vistaNeeds,
    subcategories: subcategories.data ?? [],
    errors: {
      needs: needs.error,
      entities: entities.error,
      subcategories: subcategories.error,
    },
  };
}

/**
 * Arma el body de la necesidad igual que lo hacía la SPA y valida lo mismo que el HTML5.
 * La entidad es siempre la de la sesión, nunca la del formulario.
 */
function buildNeed(body, entidadId) {
  const type = field(body, "tipo") === "EXTRAORDINARIA" ? "EXTRAORDINARIA" : "RECURRENTE";
  const descripcion = field(body, "descripcion");
  const need = {
    entidadId,
    subcategoriaId: Number(field(body, "subcategoriaId")),
    descripcion,
    cantidad: Number(field(body, "cantidad")),
    tipo: type,
  };
  const errors = [];
  if (!Number.isSafeInteger(need.entidadId) || need.entidadId < 1) errors.push("la entidad no es válida");
  if (!field(body, "subcategoriaId")) errors.push("elegí una subcategoría");
  if (!descripcion) errors.push("completá la descripción");
  if (descripcion.length > 250) errors.push("la descripción admite hasta 250 caracteres");
  if (!Number.isInteger(need.cantidad) || need.cantidad < 1) errors.push("la cantidad debe ser un número mayor o igual a 1");

  if (type === "RECURRENTE") {
    need.tipoPeriodo = field(body, "tipoPeriodo");
    need.frecuencia = Number(field(body, "frecuencia"));
    if (!Number.isInteger(need.frecuencia) || need.frecuencia < 1) errors.push("la frecuencia debe ser un número mayor o igual a 1");
  } else {
    need.motivo = field(body, "motivo");
    if (!need.motivo) errors.push("completá el motivo");
    if (need.motivo.length > 250) errors.push("el motivo admite hasta 250 caracteres");
  }
  return { need, error: errors.length ? `Revisá los datos: ${errors.join(", ")}.` : null };
}

router.get("/entidad", async (req, res) => {
  const datos = await loadEntityPage(req);
  if (datos.corregida) {
    if (datos.corregida.error) req.flash({ type: "error", toast: datos.corregida.error });
    return res.redirect(urlPaginaCorregida(req.originalUrl, PARAMETRO_PAGINA_NECESIDADES, datos.corregida.pagina, ANCLA_NECESIDADES));
  }
  res.render("entity", { title: "Entidad", ...datos });
});

router.post("/entidad/necesidades", async (req, res) => {
  const renderWithError = async (status, message) => {
    res.status(status).render("entity", {
      title: "Entidad",
      ...(await loadEntityPage(req)),
      formErrors: { need: message },
      values: { need: req.body },
    });
  };

  const session = authService.getSession(req);
  if (!isEntitySession(session)) {
    return renderWithError(403, "Iniciá sesión como entidad para registrar necesidades.");
  }
  const entidadId = entidadDeLaSesion(session);
  if (!entidadId) {
    return renderWithError(403, TEXTO_SIN_ENTIDAD);
  }

  const { need, error } = buildNeed(req.body, entidadId);
  if (error) {
    return renderWithError(400, error);
  }

  try {
    await donatrackService.createNeed(req, need);
  } catch (apiError) {
    return renderWithError(formErrorStatus(apiError), apiError.message);
  }

  req.flash({ type: "success", toast: "Necesidad registrada." });
  return res.redirect("/entidad");
});

/**
 * Baja de una necesidad (confirmada en el modal). El backend verifica que sea de la entidad de la
 * sesión y que todavía no se haya satisfecho. Vuelve a la misma página y filtro de la tabla.
 */
router.post("/entidad/necesidades/:id/eliminar", async (req, res) => {
  const volver = `${urlVueltaNecesidades(req.body?.volver)}${ANCLA_NECESIDADES}`;
  const session = authService.getSession(req);
  if (!isEntitySession(session) || !entidadDeLaSesion(session)) {
    req.flash({ type: "error", toast: session ? TEXTO_SIN_ENTIDAD : "Iniciá sesión como entidad para gestionar necesidades." });
    return res.redirect(session ? "/entidad" : "/login");
  }
  const id = leerId(req.params.id);
  if (!id) {
    req.flash({ type: "error", toast: "La necesidad no existe." });
    return res.redirect(volver);
  }

  try {
    await donatrackService.deleteNeed(req, id);
    req.flash({ type: "success", toast: "La necesidad se dio de baja." });
  } catch (error) {
    req.flash({ type: "error", toast: mensajeBajaNecesidad(error) });
  }
  return res.redirect(volver);
});

function mensajeBajaNecesidad(error) {
  if (error?.status === 403) return "Esa necesidad no es de tu entidad.";
  if (error?.status === 404) return "La necesidad ya no existe.";
  const delBackend = typeof error?.data?.mensaje === "string" ? error.data.mensaje.trim() : "";
  if (error?.status >= 400 && error?.status < 500 && delBackend) return delBackend;
  if (!(error?.status >= 400)) console.error("[entidad] Error inesperado al dar de baja una necesidad:", error);
  return "No se pudo dar de baja la necesidad. Probá de nuevo en unos minutos.";
}

export default router;
