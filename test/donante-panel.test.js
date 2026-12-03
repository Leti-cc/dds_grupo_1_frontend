import assert from "node:assert/strict";
import test from "node:test";
import { armarPanelDonante, cargarSeccion } from "../src/lib/donante-panel.js";

const conStatus = (status, message = "falló") => Object.assign(new Error(message), { status });

test("un 404 de Incentivos es una sección vacía, no un error", async () => {
  const seccion = await cargarSeccion(() => Promise.reject(conStatus(404, "Donante no encontrado: Ana")));
  assert.deepEqual(seccion, { data: null });
});

test("una falla real (5xx o sin conexión) sí es un error", async () => {
  const seccion = await cargarSeccion(() => Promise.reject(conStatus(503, "Servicio caído")));
  assert.equal(seccion.error, "Servicio caído");
});

test("donante nuevo sin perfil en Incentivos: estado inicial, sin errores", () => {
  const panel = armarPanelDonante(
    { profile: { data: null }, missions: { data: null }, badges: { data: null }, ranking: { data: null } },
    "Ana Pérez",
  );
  assert.equal(panel.sinDonaciones, true);
  assert.deepEqual(panel.errors, { profile: undefined, missions: undefined, badges: undefined, ranking: undefined });
  assert.equal(panel.profile.donations, 0);
  assert.equal(panel.profile.points, 0);
  assert.equal(panel.profile.position, "—");
  assert.equal(panel.profile.monthChange, "—");
  assert.deepEqual(panel.ranking, []);
});

test("donante nuevo con el back actualizado: perfil en cero y misiones por empezar", () => {
  const panel = armarPanelDonante({
    profile: { data: { categoriaActual: "Colaborador", donaciones: [], impactoAcumulado: 0, totalOrganizacionesAyudadas: 0, posicionRanking: 0, comparacionMensual: 0, evolucionDonacionesPorPeriodo: [0] } },
    missions: { data: [{ descripcion: "Doná 1 vez", progresoActual: 0, objetivo: 1, distanciaRestante: 1 }] },
    badges: { data: [] },
    ranking: { data: null },
  }, "Ana Pérez");
  assert.equal(panel.sinDonaciones, true);
  assert.equal(panel.misionesPorEmpezar, true);
  assert.equal(panel.missions[0].porcentaje, 0);
  assert.equal(panel.missions[0].completada, false);
  assert.equal(panel.profile.monthChange, "—");
  assert.deepEqual(panel.profile.evolution, []);
});

test("donante con donaciones: se ven sus métricas", () => {
  const panel = armarPanelDonante({
    profile: { data: { categoriaActual: "Aliado", donaciones: [{ subcategoria: "Ropa" }], impactoAcumulado: 5, totalOrganizacionesAyudadas: 2, posicionRanking: 3, comparacionMensual: 25.4, evolucionDonacionesPorPeriodo: [2, 4] } },
    missions: { data: [{ descripcion: "Doná 3 veces", progresoActual: 3, objetivo: 3, distanciaRestante: 0 }] },
    badges: { data: [{ nombre: "Primera donación" }] },
    ranking: { data: { losDestacados: [{ puesto: 1, nombreUsuario: "Ana" }] } },
  }, "Ana");
  assert.equal(panel.sinDonaciones, false);
  assert.equal(panel.misionesPorEmpezar, false);
  assert.equal(panel.profile.donations, 1);
  assert.equal(panel.profile.position, 3);
  assert.equal(panel.profile.monthChange, "+25%");
  assert.equal(panel.missions[0].completada, true);
  assert.deepEqual(panel.profile.evolution.map((e) => e.height), [50, 100]);
  assert.equal(panel.ranking.length, 1);
});

test("si el perfil falla de verdad no se lo trata como donante nuevo", () => {
  const panel = armarPanelDonante(
    { profile: { error: "Servicio caído" }, missions: { data: null }, badges: { data: null }, ranking: { data: null } },
    "Ana",
  );
  assert.equal(panel.sinDonaciones, false);
  assert.equal(panel.profile.donations, "—");
  assert.equal(panel.errors.profile, "Servicio caído");
});
