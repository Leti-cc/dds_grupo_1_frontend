import assert from "node:assert/strict";
import test from "node:test";
import { leerPaginaNotificaciones, paginacionNotificaciones } from "../routes/admin.js";

const pagina = (numero, totalPaginas) => ({ contenido: [], pagina: numero, tamanio: 10, totalElementos: totalPaginas * 10, totalPaginas });

test("con una sola página no se muestra la paginación", () => {
  assert.equal(paginacionNotificaciones(pagina(0, 1), "ultimo"), null);
});

test("los links vuelven al historial y la primera página no lleva ?page", () => {
  const vista = paginacionNotificaciones(pagina(1, 3), "ultimo");
  assert.equal(vista.texto, "Página 2 de 3");
  assert.equal(vista.anterior, "/administracion#historial-notificaciones");
  assert.equal(vista.siguiente, "/administracion?page=3#historial-notificaciones");
});

test("los links conservan el período del ranking elegido", () => {
  const vista = paginacionNotificaciones(pagina(0, 2), "2026-11");
  assert.equal(vista.anterior, null);
  assert.equal(vista.siguiente, "/administracion?periodo=2026-11&page=2#historial-notificaciones");
});

test("rechaza una respuesta que no es una página (por ejemplo, la lista del backend viejo)", () => {
  assert.throws(() => leerPaginaNotificaciones([{ id: 1 }]), /formato esperado/);
  assert.deepEqual(leerPaginaNotificaciones(pagina(0, 1)).contenido, []);
});
