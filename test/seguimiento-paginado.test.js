import assert from "node:assert/strict";
import { test } from "node:test";

import { paginarMisSeguimientos, SEGUIMIENTO_POR_PAGINA } from "../routes/public.js";

const item = (n) => ({ codigo: `COD${n}`, href: `/seguimiento?codigo=COD${n}` });
const lista = (cantidad) => Array.from({ length: cantidad }, (_, i) => item(i + 1));

test("seguimiento: hasta una página no muestra paginado ni contador", () => {
  const resultado = paginarMisSeguimientos({}, lista(SEGUIMIENTO_POR_PAGINA), null);
  assert.equal(resultado.misDonaciones.length, SEGUIMIENTO_POR_PAGINA);
  assert.equal(resultado.paginacionMisDonaciones, null);
  assert.equal(resultado.totalMisDonaciones, null);
});

test("seguimiento: muchas donaciones se paginan y conservan el código consultado", () => {
  const resultado = paginarMisSeguimientos({ pagina: "2", codigo: "COD1" }, lista(12), "COD1");
  assert.deepEqual(resultado.misDonaciones.map((d) => d.codigo), ["COD6", "COD7", "COD8", "COD9", "COD10"]);
  assert.equal(resultado.misDonaciones[0].href, "/seguimiento?codigo=COD6&pagina=2");
  assert.equal(resultado.totalMisDonaciones, "12 donaciones");
  const { paginacionMisDonaciones: p } = resultado;
  assert.equal(p.texto, "Página 2 de 3");
  assert.equal(p.anterior, "/seguimiento?codigo=COD1#mis-seguimientos-titulo");
  assert.equal(p.siguiente, "/seguimiento?codigo=COD1&pagina=3#mis-seguimientos-titulo");
  assert.deepEqual(p.saltar.ocultos, [{ nombre: "codigo", valor: "COD1" }]);
});

test("seguimiento: una página inexistente escrita a mano se corrige con aviso", () => {
  const { corregida } = paginarMisSeguimientos({ pagina: "9", ir: "pagina" }, lista(12), null);
  assert.equal(corregida.pagina, 3);
  assert.match(corregida.error, /La página 9 no existe/);
});
