import assert from "node:assert/strict";
import test from "node:test";
import { navigationFor } from "../middleware/locals.js";

const etiquetas = (links) => links.map((link) => link.label);

test("sin sesión no hay pestañas (la landing tiene los accesos)", () => {
  assert.deepEqual(etiquetas(navigationFor(null, "/", { bypass: false })), []);
});

test("una persona donante ve seguimiento, su panel y sus donaciones", () => {
  const links = etiquetas(navigationFor({ role: "DONANTE" }, "/donante", { bypass: false }));
  assert.deepEqual(links, ["Seguimiento", "Donante", "Mis donaciones"]);
});

test("en Mis donaciones se marca solo esa pestaña, no también Donante", () => {
  const activas = navigationFor({ role: "DONANTE" }, "/donante/donaciones/4", { bypass: false })
    .filter((link) => link.active)
    .map((link) => link.label);
  assert.deepEqual(activas, ["Mis donaciones"]);
});

test("una entidad ve seguimiento y sus pestañas", () => {
  const links = etiquetas(navigationFor({ role: "ENTIDAD_BENEFICIARIA" }, "/", { bypass: false }));
  assert.deepEqual(links, ["Seguimiento", "Entidad", "Donaciones asignadas"]);
});

test("en las donaciones de la entidad se marca solo esa pestaña, no también Entidad", () => {
  const entidad = { role: "ENTIDAD" };
  const activas = (ruta) =>
    navigationFor(entidad, ruta, { bypass: false }).filter((link) => link.active).map((link) => link.label);
  assert.deepEqual(activas("/entidad/donaciones"), ["Donaciones asignadas"]);
  assert.deepEqual(activas("/entidad/donaciones/12"), ["Donaciones asignadas"]);
  assert.deepEqual(activas("/entidad"), ["Entidad"]);
});

test("administración ve sus pestañas, sin seguimiento ni las de donante/entidad", () => {
  const links = etiquetas(navigationFor({ role: "ADMIN" }, "/", { bypass: false }));
  assert.deepEqual(links, ["Panel", "Donaciones", "Logística", "Categorías", "Rankings"]);
});

test("nadie ve la pestaña de fotos de entregas", () => {
  for (const role of ["DONANTE", "ENTIDAD", "ADMIN"]) {
    assert.ok(!etiquetas(navigationFor({ role }, "/", { bypass: false })).includes("Fotos de entregas"));
  }
});

test("con AUTH_DEV_BYPASS se ve todo", () => {
  assert.equal(navigationFor(null, "/", { bypass: true }).length, 10);
});

test("la misma navegación en todas las páginas del admin (marca la activa)", () => {
  const admin = { role: "ADMIN" };
  const enInicio = navigationFor(admin, "/", { bypass: false });
  const enDonaciones = navigationFor(admin, "/admin/donaciones/todas", { bypass: false });
  assert.deepEqual(etiquetas(enInicio), etiquetas(enDonaciones));
  assert.deepEqual(enDonaciones.filter((link) => link.active).map((link) => link.label), ["Donaciones"]);
  const activa = (ruta) =>
    navigationFor(admin, ruta, { bypass: false }).filter((link) => link.active).map((link) => link.label);
  assert.deepEqual(activa("/administracion"), ["Panel"]);
  assert.deepEqual(activa("/admin/rankings"), ["Rankings"]);
});
