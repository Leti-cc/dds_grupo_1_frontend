import assert from "node:assert/strict";
import test from "node:test";
import { leerPaginaNotificaciones, paginaFlota, paginacionNotificaciones } from "../routes/admin.js";

const pagina = (numero, totalPaginas) => ({ contenido: [], pagina: numero, tamanio: 10, totalElementos: totalPaginas * 10, totalPaginas });

test("con una sola página no se muestra la paginación", () => {
  assert.equal(paginacionNotificaciones(pagina(0, 1)), null);
});

test("los links vuelven al historial y la primera página no lleva ?page", () => {
  const vista = paginacionNotificaciones(pagina(1, 3));
  assert.equal(vista.texto, "Página 2 de 3");
  assert.equal(vista.anterior, "/administracion#historial-notificaciones");
  assert.equal(vista.siguiente, "/administracion?page=3#historial-notificaciones");
});

test("en la primera página no hay link anterior", () => {
  const vista = paginacionNotificaciones(pagina(0, 2));
  assert.equal(vista.anterior, null);
  assert.equal(vista.siguiente, "/administracion?page=2#historial-notificaciones");
});

test("el historial conserva la página de la flota y ofrece ir a una página", () => {
  const vista = paginacionNotificaciones(pagina(0, 4), "/administracion?flota=2&page=1&ir=page");
  assert.equal(vista.siguiente, "/administracion?flota=2&page=2#historial-notificaciones");
  assert.deepEqual(vista.saltar.ocultos, [{ nombre: "flota", valor: "2" }]);
  assert.equal(vista.saltar.total, 4);
});

test("la flota se pagina de a 10 con su propio parámetro", () => {
  const camiones = Array.from({ length: 23 }, (_, i) => ({ patente: `AA${i}` }));
  const flota = paginaFlota(camiones, 3, "/administracion?page=2");
  assert.equal(flota.camiones.length, 3);
  assert.equal(flota.totalPaginas, 3);
  assert.equal(flota.paginacion.texto, "Página 3 de 3");
  assert.equal(flota.paginacion.anterior, "/administracion?page=2&flota=2#flota-registrada");
  assert.equal(paginaFlota(camiones.slice(0, 4), 1).paginacion, null);
});

test("rechaza una respuesta que no es una página (por ejemplo, la lista del backend viejo)", () => {
  assert.throws(() => leerPaginaNotificaciones([{ id: 1 }]), /formato esperado/);
  assert.deepEqual(leerPaginaNotificaciones(pagina(0, 1)).contenido, []);
});
