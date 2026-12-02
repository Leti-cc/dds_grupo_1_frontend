import assert from "node:assert/strict";
import test from "node:test";
import { validarCategoria, validarSubcategoria, vistaCategorias } from "../src/lib/categorias.js";
import { ApiError } from "../src/services/api-client.js";
import { mensajeDeError, MENSAJE_NO_DISPONIBLE } from "../src/services/categorias-client.js";

test("categoría: exige nombre y lo recorta", () => {
  assert.equal(validarCategoria({ nombre: "   " }).valido, false);
  const { valido, datos } = validarCategoria({ nombre: "  Alimentos " });
  assert.equal(valido, true);
  assert.deepEqual(datos, { nombre: "Alimentos" });
});

test("categoría: rechaza nombres de más de 100 caracteres", () => {
  const { valido, errores } = validarCategoria({ nombre: "x".repeat(101) });
  assert.equal(valido, false);
  assert.match(errores.nombre, /100/);
});

test("subcategoría: arma el body con los checkboxes", () => {
  const { valido, datos } = validarSubcategoria(
    { nombre: "Leche", categoriaId: "3", perecedero: "true" },
    [1, 3],
  );
  assert.equal(valido, true);
  assert.deepEqual(datos, { nombre: "Leche", categoriaId: 3, perecedero: true, requiereEstadoUso: false });
});

test("subcategoría: exige categoría existente", () => {
  assert.equal(validarSubcategoria({ nombre: "Leche" }).errores.categoriaId, "Elegí la categoría.");
  assert.equal(
    validarSubcategoria({ nombre: "Leche", categoriaId: "9" }, [1, 3]).errores.categoriaId,
    "La categoría elegida no existe.",
  );
  assert.ok(validarSubcategoria({ nombre: "Leche", categoriaId: "abc" }).errores.categoriaId);
});

const categorias = [
  { id: 2, nombre: "Ropa" },
  { id: 1, nombre: "Alimentos" },
];
const subcategorias = [
  { id: 10, nombre: "Remeras", categoriaId: 2, categoriaNombre: "Ropa", perecedero: false, requiereEstadoUso: true },
  { id: 11, nombre: "Leche", categoriaId: 1, categoriaNombre: "Alimentos", perecedero: true, requiereEstadoUso: false },
  { id: 12, nombre: "Arroz", categoriaId: 1, categoriaNombre: "Alimentos", perecedero: false, requiereEstadoUso: false },
];

test("vista: ordena, cuenta subcategorías y solo deja borrar categorías vacías", () => {
  const vista = vistaCategorias([...categorias, { id: 3, nombre: "Higiene" }], subcategorias);
  assert.deepEqual(vista.categorias.map((c) => c.nombre), ["Alimentos", "Higiene", "Ropa"]);
  assert.deepEqual(vista.categorias.map((c) => c.cantidadSubcategorias), [2, 0, 1]);
  assert.deepEqual(vista.categorias.map((c) => c.sePuedeEliminar), [false, true, false]);
  assert.deepEqual(vista.subcategorias.map((s) => s.nombre), ["Arroz", "Leche", "Remeras"]);
});

test("vista: filtra subcategorías por categoría y precarga el alta con ese filtro", () => {
  const vista = vistaCategorias(categorias, subcategorias, { categoriaFiltro: "2" });
  assert.deepEqual(vista.subcategorias.map((s) => s.id), [10]);
  assert.equal(vista.totalSubcategorias, 3);
  assert.equal(vista.altaSubcategoria.valores.categoriaId, "2");
});

test("vista: reabre el diálogo que volvió con error, con lo cargado", () => {
  const formulario = {
    dialogo: "editar-subcategoria-11",
    valores: { nombre: "", categoriaId: "1" },
    errores: { nombre: "Ingresá el nombre de la subcategoría." },
  };
  const vista = vistaCategorias(categorias, subcategorias, { formulario });
  const leche = vista.subcategorias.find((s) => s.id === 11);
  assert.equal(leche.abierto, true);
  assert.equal(leche.valores.nombre, "");
  assert.equal(vista.subcategorias.find((s) => s.id === 10).abierto, false);
  assert.equal(vista.altaCategoria.dialogo, undefined);
});

test("cliente: usa el mensaje del ErrorDTO en los 4xx y uno genérico en el resto", () => {
  const conflicto = new ApiError("Conflict", {
    status: 409,
    data: { status: 409, codigo: "CATEGORIA_EN_USO", mensaje: "No se puede eliminar la categoría." },
  });
  assert.equal(mensajeDeError(conflicto, "porDefecto"), "No se puede eliminar la categoría.");
  assert.equal(mensajeDeError(new ApiError("x", { status: 500, data: { mensaje: "interno" } }), "porDefecto"), "porDefecto");
  assert.equal(mensajeDeError(new ApiError("x", { status: 0 }), "porDefecto"), MENSAJE_NO_DISPONIBLE);
  assert.match(mensajeDeError(new ApiError("x", { status: 403 }), "porDefecto"), /permisos/);
});
