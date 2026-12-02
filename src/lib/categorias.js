// Validación y armado de la vista del ABM de categorías y subcategorías. Funciones puras, testeables.

export const LARGO_MAXIMO_NOMBRE = 100;

const leer = (body, campo) => String(body?.[campo] ?? "").trim();
// Un checkbox HTML sin tildar no viaja en el form; tildado manda "on" (o el value que tenga).
const tildado = (body, campo) => body?.[campo] !== undefined && body[campo] !== "" && body[campo] !== "false";

function validarNombre(texto, recurso) {
  if (!texto) return `Ingresá el nombre de ${recurso}.`;
  if (texto.length > LARGO_MAXIMO_NOMBRE) return `El nombre admite hasta ${LARGO_MAXIMO_NOMBRE} caracteres.`;
  return null;
}

/** @returns {{ datos: object, errores: object, valores: object, valido: boolean }} */
export function validarCategoria(body) {
  const nombre = leer(body, "nombre");
  const errores = {};
  const errorNombre = validarNombre(nombre, "la categoría");
  if (errorNombre) errores.nombre = errorNombre;
  return { datos: { nombre }, errores, valores: { nombre }, valido: !Object.keys(errores).length };
}

/**
 * @param categoriasIds ids válidos (como string o número); si se pasa, la categoría elegida debe estar.
 * @returns {{ datos: object, errores: object, valores: object, valido: boolean }}
 */
export function validarSubcategoria(body, categoriasIds) {
  const nombre = leer(body, "nombre");
  const categoriaTexto = leer(body, "categoriaId");
  const categoriaId = Number(categoriaTexto);
  const perecedero = tildado(body, "perecedero");
  const requiereEstadoUso = tildado(body, "requiereEstadoUso");

  const errores = {};
  const errorNombre = validarNombre(nombre, "la subcategoría");
  if (errorNombre) errores.nombre = errorNombre;
  if (!categoriaTexto) {
    errores.categoriaId = "Elegí la categoría.";
  } else if (
    !Number.isInteger(categoriaId) ||
    categoriaId <= 0 ||
    (categoriasIds && !categoriasIds.map(String).includes(String(categoriaId)))
  ) {
    errores.categoriaId = "La categoría elegida no existe.";
  }

  return {
    datos: { nombre, categoriaId, perecedero, requiereEstadoUso },
    errores,
    valores: { nombre, categoriaId: categoriaTexto, perecedero, requiereEstadoUso },
    valido: !Object.keys(errores).length,
  };
}

const porNombre = (a, b) => String(a.nombre ?? "").localeCompare(String(b.nombre ?? ""), "es");

/**
 * Arma lo que muestra la pantalla: categorías con la cantidad de subcategorías (para saber si se
 * pueden borrar) y subcategorías filtradas por categoría, ambas ordenadas por nombre.
 *
 * @param formulario { dialogo, valores, errores } del form que volvió con error, para reabrirlo.
 */
export function vistaCategorias(categorias, subcategorias, { categoriaFiltro, formulario } = {}) {
  const cantidadPorCategoria = new Map();
  for (const sub of subcategorias) {
    const clave = String(sub.categoriaId ?? "");
    cantidadPorCategoria.set(clave, (cantidadPorCategoria.get(clave) ?? 0) + 1);
  }
  const nombrePorCategoria = new Map(categorias.map((cat) => [String(cat.id), cat.nombre]));
  const reabrir = (dialogo) => (formulario?.dialogo === dialogo ? formulario : null);

  const filasCategorias = [...categorias].sort(porNombre).map((cat) => {
    const cantidad = cantidadPorCategoria.get(String(cat.id)) ?? 0;
    const dialogo = `editar-categoria-${cat.id}`;
    const conError = reabrir(dialogo);
    return {
      ...cat,
      cantidadSubcategorias: cantidad,
      sePuedeEliminar: cantidad === 0,
      dialogoEditar: dialogo,
      abierto: Boolean(conError),
      valores: conError?.valores ?? { nombre: cat.nombre },
      errores: conError?.errores ?? {},
    };
  });

  const filtro = categoriaFiltro ? String(categoriaFiltro) : "";
  const filasSubcategorias = subcategorias
    .filter((sub) => !filtro || String(sub.categoriaId) === filtro)
    .sort((a, b) => {
      const categoria = String(a.categoriaNombre ?? "").localeCompare(String(b.categoriaNombre ?? ""), "es");
      return categoria || porNombre(a, b);
    })
    .map((sub) => {
      const dialogo = `editar-subcategoria-${sub.id}`;
      const conError = reabrir(dialogo);
      return {
        ...sub,
        categoriaNombre: sub.categoriaNombre ?? nombrePorCategoria.get(String(sub.categoriaId)) ?? "Sin categoría",
        dialogoEditar: dialogo,
        abierto: Boolean(conError),
        valores: conError?.valores ?? {
          nombre: sub.nombre,
          categoriaId: sub.categoriaId,
          perecedero: sub.perecedero,
          requiereEstadoUso: sub.requiereEstadoUso,
        },
        errores: conError?.errores ?? {},
      };
    });

  return {
    categorias: filasCategorias,
    subcategorias: filasSubcategorias,
    categoriaFiltro: filtro,
    totalSubcategorias: subcategorias.length,
    altaCategoria: reabrir("alta-categoria") ?? { valores: {}, errores: {} },
    altaSubcategoria: reabrir("alta-subcategoria") ?? { valores: { categoriaId: filtro }, errores: {} },
  };
}
