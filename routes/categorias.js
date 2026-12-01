import { Router } from "express";
import { validarCategoria, validarSubcategoria, vistaCategorias } from "../src/lib/categorias.js";
import { formErrorStatus, readArray } from "../src/lib/page-data.js";
import * as api from "../src/services/categorias-client.js";

// ABM de categorías y subcategorías (solo ADMIN: server.js monta este router detrás de requireRole).
const router = Router();
const VISTA = "admin/categorias/listado";
const URL_BASE = "/admin/categorias";
const ID_VALIDO = /^\d+$/;

function mensajeDe(error, porDefecto) {
  if (!error.mensajeUsuario) {
    console.error("[categorias] Error inesperado:", error);
  }
  return error.mensajeUsuario ?? porDefecto;
}

/** El filtro por categoría viaja como ?categoriaId= y, en los POST, como campo oculto "filtro". */
function leerFiltro(valor) {
  const texto = String(valor ?? "").trim();
  return ID_VALIDO.test(texto) ? texto : "";
}

const urlConFiltro = (filtro) => (filtro ? `${URL_BASE}?categoriaId=${filtro}` : URL_BASE);

async function cargar(req) {
  try {
    const [categorias, subcategorias] = await Promise.all([api.listarCategorias(req), api.listarSubcategorias(req)]);
    return {
      categorias: readArray(categorias, "categorías"),
      subcategorias: readArray(subcategorias, "subcategorías"),
    };
  } catch (error) {
    return {
      noDisponible: api.esServicioNoDisponible(error),
      error: mensajeDe(error, "No se pudieron cargar las categorías."),
    };
  }
}

async function renderListado(req, res, { status = 200, filtro = "", formulario, errorFormulario } = {}) {
  const datos = await cargar(req);
  const cargado = Boolean(datos.categorias);
  res.status(status).render(VISTA, {
    title: "Categorías",
    cargado,
    servicioNoDisponible: datos.noDisponible,
    errorCarga: datos.noDisponible ? undefined : datos.error,
    errorFormulario,
    ...vistaCategorias(datos.categorias ?? [], datos.subcategorias ?? [], { categoriaFiltro: filtro, formulario }),
  });
}

/**
 * Valida, llama a la API y hace Post/Redirect/Get. Si falla, vuelve a mostrar la pantalla con el
 * diálogo del formulario abierto, lo cargado y el error.
 */
async function procesar(req, res, { dialogo, validar, enviar, exito }) {
  const filtro = leerFiltro(req.body?.filtro);
  const { datos, errores, valores, valido } = await validar();
  if (!valido) {
    return renderListado(req, res, { status: 400, filtro, formulario: { dialogo, valores, errores } });
  }
  try {
    await enviar(datos);
  } catch (error) {
    const mensaje = mensajeDe(error, "No se pudo guardar el cambio.");
    if (error.status === 404) {
      // Otra persona la borró mientras tanto: no hay diálogo que reabrir, se avisa arriba.
      req.flash({ type: "error", toast: mensaje });
      return res.redirect(urlConFiltro(filtro));
    }
    return renderListado(req, res, {
      status: formErrorStatus(error),
      filtro,
      formulario: { dialogo, valores, errores: { general: mensaje } },
    });
  }
  req.flash({ type: "success", toast: exito(datos) });
  return res.redirect(urlConFiltro(filtro));
}

async function eliminar(req, res, { borrar, exito, porDefecto }) {
  const filtro = leerFiltro(req.body?.filtro);
  try {
    await borrar();
    req.flash({ type: "success", toast: exito });
  } catch (error) {
    req.flash({ type: "error", toast: mensajeDe(error, porDefecto) });
  }
  return res.redirect(urlConFiltro(filtro));
}

async function idsDeCategorias(req) {
  try {
    return readArray(await api.listarCategorias(req), "categorías").map((cat) => cat.id);
  } catch {
    return undefined; // Sin la lista, que valide el backend.
  }
}

// Un :id que no es numérico no llega a la API.
router.param("id", (req, res, next, id) => {
  if (!ID_VALIDO.test(id)) {
    req.flash({ type: "error", toast: "El identificador no es válido." });
    return res.redirect(URL_BASE);
  }
  return next();
});

router.get("/", (req, res) => renderListado(req, res, { filtro: leerFiltro(req.query.categoriaId) }));

// ----- Categorías -----

router.post("/categorias", (req, res) =>
  procesar(req, res, {
    dialogo: "alta-categoria",
    validar: () => validarCategoria(req.body),
    enviar: (datos) => api.crearCategoria(req, datos),
    exito: (datos) => `Categoría "${datos.nombre}" creada.`,
  }),
);

router.post("/categorias/:id/editar", (req, res) =>
  procesar(req, res, {
    dialogo: `editar-categoria-${req.params.id}`,
    validar: () => validarCategoria(req.body),
    enviar: (datos) => api.modificarCategoria(req, req.params.id, datos),
    exito: (datos) => `Categoría "${datos.nombre}" actualizada.`,
  }),
);

router.post("/categorias/:id/eliminar", (req, res) =>
  eliminar(req, res, {
    borrar: () => api.eliminarCategoria(req, req.params.id),
    exito: "Categoría eliminada.",
    porDefecto: "No se pudo eliminar la categoría.",
  }),
);

// ----- Subcategorías -----

router.post("/subcategorias", (req, res) =>
  procesar(req, res, {
    dialogo: "alta-subcategoria",
    validar: async () => validarSubcategoria(req.body, await idsDeCategorias(req)),
    enviar: (datos) => api.crearSubcategoria(req, datos),
    exito: (datos) => `Subcategoría "${datos.nombre}" creada.`,
  }),
);

router.post("/subcategorias/:id/editar", (req, res) =>
  procesar(req, res, {
    dialogo: `editar-subcategoria-${req.params.id}`,
    validar: async () => validarSubcategoria(req.body, await idsDeCategorias(req)),
    enviar: (datos) => api.modificarSubcategoria(req, req.params.id, datos),
    exito: (datos) => `Subcategoría "${datos.nombre}" actualizada.`,
  }),
);

router.post("/subcategorias/:id/eliminar", (req, res) =>
  eliminar(req, res, {
    borrar: () => api.eliminarSubcategoria(req, req.params.id),
    exito: "Subcategoría eliminada.",
    porDefecto: "No se pudo eliminar la subcategoría.",
  }),
);

export default router;
