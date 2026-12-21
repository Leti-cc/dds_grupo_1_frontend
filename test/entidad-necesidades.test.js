import assert from "node:assert/strict";
import { test } from "node:test";
import {
  leerFiltroNecesidades,
  NECESIDADES_POR_PAGINA,
  urlVueltaNecesidades,
  vistaNecesidades,
} from "../src/lib/necesidades-vista.js";

const necesidades = (cantidad, activa) =>
  Array.from({ length: cantidad }, (_, indice) => ({ id: (activa ? 100 : 200) + indice, subcategoriaNombre: "Leche", activa }));

test("filtro de necesidades: solo activas, inactivas o todas", () => {
  assert.equal(leerFiltroNecesidades("activas"), "activas");
  assert.equal(leerFiltroNecesidades(["INACTIVAS"]), "inactivas");
  assert.equal(leerFiltroNecesidades("cualquiera"), "");
  assert.equal(leerFiltroNecesidades(undefined), "");
});

test("pagina de a 5, con las activas primero y la métrica de activas sobre el total", () => {
  const lista = [...necesidades(3, false), ...necesidades(12, true)];
  const vista = vistaNecesidades(lista, {});

  assert.equal(vista.necesidades.length, NECESIDADES_POR_PAGINA);
  assert.ok(vista.necesidades.every((necesidad) => necesidad.activa));
  assert.equal(vista.totalActivas, 12);
  assert.equal(vista.totalTexto, "15 necesidades");
  assert.equal(vista.paginacion.texto, "Página 1 de 3");
  assert.equal(vista.paginacion.siguiente, "/entidad?paginaNecesidades=2#necesidades-titulo");

  const tercera = vistaNecesidades(lista, { paginaNecesidades: "3" });
  assert.equal(tercera.necesidades.length, 5);
  assert.deepEqual(tercera.necesidades.map((necesidad) => necesidad.activa), [true, true, false, false, false]);
  assert.equal(tercera.urlActual, "/entidad?paginaNecesidades=3");
});

test("el filtro se conserva en el paginado y solo las activas se pueden dar de baja", () => {
  const lista = [...necesidades(2, true), ...necesidades(11, false)];
  const vista = vistaNecesidades(lista, { necesidades: "inactivas" });

  assert.equal(vista.necesidades.length, NECESIDADES_POR_PAGINA);
  assert.ok(vista.necesidades.every((necesidad) => !necesidad.puedeEliminar));
  assert.equal(vista.paginacion.siguiente, "/entidad?necesidades=inactivas&paginaNecesidades=2#necesidades-titulo");
  assert.equal(vista.totalActivas, 2);

  const activas = vistaNecesidades(lista, { necesidades: "activas" });
  assert.deepEqual(activas.necesidades.map((necesidad) => necesidad.puedeEliminar), [true, true]);
  assert.equal(activas.necesidades[0].dialogBaja, "baja-necesidad-100");
  assert.equal(activas.paginacion, null);
});

test("una página que no existe se corrige", () => {
  const vista = vistaNecesidades(necesidades(3, true), { paginaNecesidades: "9" });
  assert.deepEqual(vista.corregida, { pagina: 1, error: null });
});

test("la vuelta después de dar de baja solo apunta al panel de la entidad", () => {
  assert.equal(urlVueltaNecesidades("/entidad?necesidades=activas&paginaNecesidades=3"), "/entidad?necesidades=activas&paginaNecesidades=3");
  assert.equal(urlVueltaNecesidades("https://malicioso.com/entidad"), "/entidad");
  assert.equal(urlVueltaNecesidades("//malicioso.com/entidad"), "/entidad");
  assert.equal(urlVueltaNecesidades("/entidad/donaciones"), "/entidad");
  assert.equal(urlVueltaNecesidades(undefined), "/entidad");
});
