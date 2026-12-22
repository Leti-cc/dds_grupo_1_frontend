// Necesidades del panel de la entidad: filtro por estado, paginado y datos de cada fila.
// El backend devuelve todas las necesidades de la entidad; se filtran y paginan acá, igual que
// "Todas las donaciones" del admin. Funciones puras: se testean sin Express.

import { leerPagina } from "./asignaciones-validacion.js";
import { conParametros, resolverPaginaPedida, vistaPaginacion } from "./asignaciones-vista.js";

export const URL_ENTIDAD = "/entidad";
export const NECESIDADES_POR_PAGINA = 5;
export const PARAMETRO_FILTRO_NECESIDADES = "necesidades";
export const PARAMETRO_PAGINA_NECESIDADES = "paginaNecesidades";
export const ANCLA_NECESIDADES = "#necesidades-titulo";

const FILTROS = Object.freeze({
  activas: { texto: "Activas", activa: true },
  inactivas: { texto: "Satisfechas", activa: false },
});

const primero = (valor) => (Array.isArray(valor) ? valor[0] : valor);

/** "activas", "inactivas" o "" (todas). */
export function leerFiltroNecesidades(valor) {
  const texto = String(primero(valor) ?? "").trim().toLowerCase();
  return Object.hasOwn(FILTROS, texto) ? texto : "";
}

export function opcionesFiltroNecesidades(seleccionado) {
  return [
    { valor: "", texto: "Todas", seleccionado: !seleccionado },
    ...Object.entries(FILTROS).map(([valor, { texto }]) => ({ valor, texto, seleccionado: valor === seleccionado })),
  ];
}

const esActiva = (necesidad) => necesidad?.activa === true;

export function textoCantidadNecesidades(cantidad) {
  return cantidad === 1 ? "1 necesidad" : `${cantidad} necesidades`;
}

/** Fila de la tabla. Solo las necesidades que todavía no se satisficieron se pueden dar de baja. */
export function vistaNecesidad(necesidad) {
  const activa = esActiva(necesidad);
  return {
    ...necesidad,
    activa,
    puedeEliminar: activa && necesidad?.id != null,
    dialogBaja: `baja-necesidad-${necesidad?.id}`,
  };
}

/**
 * Lista de necesidades para el panel según la URL (?necesidades=activas&paginaNecesidades=2).
 * Devuelve { corregida } si la página pedida no existe (para redirigir), o los datos de la vista.
 * Las activas van primero; dentro de cada grupo se respeta el orden del backend.
 */
export function vistaNecesidades(necesidades, query = {}) {
  const todas = Array.isArray(necesidades) ? necesidades : [];
  const filtro = leerFiltroNecesidades(query[PARAMETRO_FILTRO_NECESIDADES]);
  const ordenadas = [...todas.filter(esActiva), ...todas.filter((necesidad) => !esActiva(necesidad))];
  const filtradas = filtro ? ordenadas.filter((necesidad) => esActiva(necesidad) === FILTROS[filtro].activa) : ordenadas;

  const totalPaginas = Math.max(Math.ceil(filtradas.length / NECESIDADES_POR_PAGINA), 1);
  const corregida = resolverPaginaPedida(query, totalPaginas, PARAMETRO_PAGINA_NECESIDADES);
  if (corregida) {
    return { corregida };
  }
  const pagina = Math.min(leerPagina(query[PARAMETRO_PAGINA_NECESIDADES]), totalPaginas);
  const urlFiltro = conParametros(URL_ENTIDAD, { [PARAMETRO_FILTRO_NECESIDADES]: filtro || null });

  return {
    necesidades: filtradas
      .slice((pagina - 1) * NECESIDADES_POR_PAGINA, pagina * NECESIDADES_POR_PAGINA)
      .map(vistaNecesidad),
    totalActivas: todas.filter(esActiva).length,
    hayNecesidades: todas.length > 0,
    totalTexto: textoCantidadNecesidades(filtradas.length),
    filtro,
    filtroActivo: Boolean(filtro),
    opcionesFiltro: opcionesFiltroNecesidades(filtro),
    paginacion: vistaPaginacion({ pagina: pagina - 1, totalPaginas }, urlFiltro, {
      parametro: PARAMETRO_PAGINA_NECESIDADES,
      ancla: ANCLA_NECESIDADES,
    }),
    // Adónde volver después de dar de baja: la misma página y filtro.
    urlActual: conParametros(urlFiltro, { [PARAMETRO_PAGINA_NECESIDADES]: pagina > 1 ? pagina : null }),
  };
}

/** URL de vuelta del formulario de baja: solo el panel de la entidad, con sus parámetros. */
export function urlVueltaNecesidades(valor) {
  const texto = String(primero(valor) ?? "").trim();
  try {
    const base = "http://bff.local";
    const url = new URL(texto, base);
    if (!texto.startsWith(URL_ENTIDAD) || url.origin !== base || url.pathname !== URL_ENTIDAD) {
      return URL_ENTIDAD;
    }
    const filtro = leerFiltroNecesidades(url.searchParams.get(PARAMETRO_FILTRO_NECESIDADES));
    const pagina = leerPagina(url.searchParams.get(PARAMETRO_PAGINA_NECESIDADES));
    return conParametros(URL_ENTIDAD, {
      [PARAMETRO_FILTRO_NECESIDADES]: filtro || null,
      [PARAMETRO_PAGINA_NECESIDADES]: pagina > 1 ? pagina : null,
    });
  } catch {
    return URL_ENTIDAD;
  }
}
