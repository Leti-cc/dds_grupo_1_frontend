import assert from "node:assert/strict";
import test from "node:test";
import { datosDelFormulario, destinoTrasLogin, necesitaCompletarPerfil } from "../src/lib/perfil-donante.js";

test("un donante nuevo por Google va a completar el perfil", () => {
  const user = { role: "DONANTE", perfilPendiente: true };
  assert.equal(necesitaCompletarPerfil(user), true);
  assert.equal(destinoTrasLogin(user), "/completar-perfil");
});

test("un donante ya vinculado va a su panel", () => {
  const user = { role: "DONANTE", donanteId: 7 };
  assert.equal(necesitaCompletarPerfil(user), false);
  assert.equal(destinoTrasLogin(user), "/donante");
});

test("si ya tiene donanteId no se le pide el perfil aunque quede la marca", () => {
  assert.equal(necesitaCompletarPerfil({ role: "DONANTE", perfilPendiente: true, donanteId: 3 }), false);
});

test("otros roles nunca completan perfil de donante", () => {
  assert.equal(destinoTrasLogin({ role: "ENTIDAD", perfilPendiente: true }), "/entidad");
  assert.equal(destinoTrasLogin({ role: "ADMIN" }), "/administracion");
});

test("el email sale de la sesión, no de lo que mande el navegador", () => {
  const datos = datosDelFormulario({ nombre: "Ana", email: "otro@mail.com" }, { email: "ana@gmail.com" });
  assert.equal(datos.email, "ana@gmail.com");
  assert.equal(datos.nombre, "Ana");
});
