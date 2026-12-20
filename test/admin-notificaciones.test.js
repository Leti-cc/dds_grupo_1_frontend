import assert from "node:assert/strict";
import test from "node:test";
import { leerPaginaNotificaciones, paginacionNotificaciones } from "../routes/admin.js";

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

test("rechaza una respuesta que no es una página (por ejemplo, la lista del backend viejo)", () => {
  assert.throws(() => leerPaginaNotificaciones([{ id: 1 }]), /formato esperado/);
  assert.deepEqual(leerPaginaNotificaciones(pagina(0, 1)).contenido, []);
});
