import { ApiError, apiRequest } from "./api-client.js";

export const MENSAJE_NO_DISPONIBLE = "El servicio de donaciones no está disponible en este momento";

/**
 * Llama al ABM de categorías del servicio de donaciones y deja en error.mensajeUsuario un texto
 * apto para la pantalla. Los 4xx traen un ErrorDTO { status, codigo, mensaje } con un mensaje ya
 * pensado para el usuario (por ejemplo "Ya existe la categoría ..."), así que se usa ese.
 */
async function llamar(req, path, opciones, mensajePorDefecto) {
  try {
    return await apiRequest(req, "donaciones", `/api${path}`, opciones);
  } catch (error) {
    if (error instanceof ApiError) {
      error.mensajeUsuario = mensajeDeError(error, mensajePorDefecto);
    }
    throw error;
  }
}

export function mensajeDeError(error, mensajePorDefecto) {
  if (error.status === 0) {
    return MENSAJE_NO_DISPONIBLE;
  }
  if (error.status === 401 || error.status === 403) {
    return "Tu sesión no tiene permisos de administración para modificar categorías.";
  }
  const mensajeBackend = error.data && typeof error.data === "object" ? error.data.mensaje : null;
  if (error.status >= 400 && error.status < 500 && mensajeBackend) {
    return mensajeBackend;
  }
  return mensajePorDefecto;
}

export function esServicioNoDisponible(error) {
  return error instanceof ApiError && error.status === 0;
}

const segmento = (valor) => encodeURIComponent(valor);

export function listarCategorias(req) {
  return llamar(req, "/categorias", {}, "No se pudieron cargar las categorías.");
}

export function crearCategoria(req, categoria) {
  return llamar(req, "/categorias", { method: "POST", body: categoria }, "No se pudo crear la categoría.");
}

export function modificarCategoria(req, id, categoria) {
  return llamar(
    req,
    `/categorias/${segmento(id)}`,
    { method: "PUT", body: categoria },
    "No se pudo modificar la categoría.",
  );
}

export function eliminarCategoria(req, id) {
  return llamar(req, `/categorias/${segmento(id)}`, { method: "DELETE" }, "No se pudo eliminar la categoría.");
}

export function listarSubcategorias(req) {
  return llamar(req, "/subcategorias", {}, "No se pudieron cargar las subcategorías.");
}

export function crearSubcategoria(req, subcategoria) {
  return llamar(
    req,
    "/subcategorias",
    { method: "POST", body: subcategoria },
    "No se pudo crear la subcategoría.",
  );
}

export function modificarSubcategoria(req, id, subcategoria) {
  return llamar(
    req,
    `/subcategorias/${segmento(id)}`,
    { method: "PUT", body: subcategoria },
    "No se pudo modificar la subcategoría.",
  );
}

export function eliminarSubcategoria(req, id) {
  return llamar(
    req,
    `/subcategorias/${segmento(id)}`,
    { method: "DELETE" },
    "No se pudo eliminar la subcategoría. Revisá que no haya bienes o necesidades que la usen.",
  );
}
