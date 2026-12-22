import assert from "node:assert/strict";
import { test } from "node:test";
import { opcionesCategoria, pasosIngreso, vistaDonante, vistaFilas, vistaProgresoImportacion, vistaResultadoImportacion, vistaSegmentacion } from "../src/lib/ingreso-vista.js";

test("pasosIngreso marca hecho, actual y pendiente", () => {
  const pasos = pasosIngreso(2, { 1: "/x" });
  assert.deepEqual(pasos.map((p) => p.estado), ["hecho", "actual", "pendiente"]);
  assert.equal(pasos[0].href, "/x");
  assert.equal(pasos[1].href, null);
});

test("vistaDonante resuelve humana y jurídica", () => {
  const h = vistaDonante({ id: 1, tipo: "HUMANA", nombre: "Ana", apellido: "Pérez", dni: "1", contactos: [{ medio: "MAIL", valor: "a@b.com" }] });
  assert.equal(h.nombre, "Ana Pérez");
  assert.equal(h.email, "a@b.com");
  assert.equal(h.hrefElegir, "/admin/donaciones/nueva/1");
  assert.equal(h.documentoEtiqueta, "DNI");
  assert.equal(h.documento, "1");
  const extranjera = vistaDonante({ id: 3, tipo: "HUMANA", nombre: "John", tipoDocumento: "PASAPORTE", numeroDocumento: "AAB123456" });
  assert.equal(extranjera.documentoEtiqueta, "Pasaporte");
  assert.equal(extranjera.documento, "AAB123456");
  const j = vistaDonante({ id: 2, tipo: "JURIDICA", razonSocial: "X SA", cuit: "30-1", tipoPersonaJuridica: "ONG" });
  assert.equal(j.documentoEtiqueta, "CUIT");
  assert.equal(j.email, "—");
});

test("opcionesCategoria ofrece categorías únicas, ordenadas y selecciona la que contiene la subcategoría", () => {
  const subs = [
    { id: 2, nombre: "Sillas", categoriaId: 20, categoriaNombre: "Mobiliario", requiereEstadoUso: true },
    { id: 1, nombre: "Arroz", categoriaId: 10, categoriaNombre: "Alimentos", perecedero: true },
    { id: 3, nombre: "Mesas", categoriaId: 20, categoriaNombre: "Mobiliario" },
  ];
  assert.deepEqual(opcionesCategoria(subs, 20), [
    { valor: "10", texto: "Alimentos", seleccionado: false },
    { valor: "20", texto: "Mobiliario", seleccionado: true },
  ]);
  const [mobiliario, arroz] = vistaFilas([{ subcategoriaId: "2" }, {}], subs);
  assert.equal(mobiliario.categorias.find((opcion) => opcion.seleccionado).valor, "20");
  assert.deepEqual(mobiliario.subcategorias.map(({ texto, oculta, requiereEstadoUso }) => [texto, oculta, requiereEstadoUso]), [
    ["Arroz", true, false],
    ["Mesas", false, false],
    ["Sillas", false, true],
  ]);
  assert.equal(arroz.categoriaSeleccionada, false);
  assert.equal(arroz.subcategorias.every((opcion) => !opcion.oculta), true);
  assert.equal(arroz.textoSubcategoria, "Primero elegí una categoría");
});

test("vistaFilas muestra los campos según la subcategoría", () => {
  const subs = [{ id: 1, nombre: "Arroz", categoriaNombre: "A", perecedero: true }, { id: 2, nombre: "Silla", categoriaNombre: "M", requiereEstadoUso: true }];
  const [a, b] = vistaFilas([{ subcategoriaId: "1" }, { subcategoriaId: "2" }], subs);
  assert.deepEqual([a.muestraVencimiento, a.muestraMedida, a.muestraEstadoUso], [true, true, false]);
  assert.deepEqual([b.muestraVencimiento, b.muestraMedida, b.muestraEstadoUso], [false, false, true]);
  assert.deepEqual([a.categorias.find((opcion) => opcion.seleccionado).texto, b.subcategorias.find((opcion) => opcion.seleccionada).texto], ["A", "Silla"]);
  assert.equal(b.ids.nombre, "item-2-nombre");
});

test("vistaSegmentacion y vistaResultadoImportacion", () => {
  const s = vistaSegmentacion([{ id: 1, items: [{}, {}], cantidadTotal: 3, donanteNombre: "Ana", donanteId: 4 }], "/v");
  assert.equal(s.titulo, "Se registró 1 donación");
  assert.equal(s.donanteId, 4);
  const errores = Array.from({ length: 60 }, (_, i) => ({ linea: i + 2, motivo: "x" }));
  const r = vistaResultadoImportacion({ totalProcesados: 100, creados: 40, actualizados: 0, errores });
  assert.equal(r.estado, "info");
  assert.equal(r.errores.length, 50);
  assert.equal(r.erroresOmitidos, 10);
  assert.equal(vistaResultadoImportacion({ totalProcesados: 1, creados: 1, actualizados: 0, errores: [] }).estado, "success");
});

test("importación en segundo plano: avance y total real de errores", () => {
  const avance = vistaProgresoImportacion({ id: "abc", estado: "EN_CURSO", totalFilas: 20000, totalProcesados: 2500, creados: 2400, actualizados: 90, cantidadErrores: 10 });
  assert.equal(avance.porcentaje, 12);
  assert.equal(avance.procesados, 2500);
  assert.equal(avance.total, 20000);

  // El backend guarda los primeros 500 errores pero informa el total.
  const errores = Array.from({ length: 500 }, (_, i) => ({ linea: i + 2, motivo: "x" }));
  const fin = vistaResultadoImportacion({ estado: "FINALIZADA", totalProcesados: 20000, creados: 18000, actualizados: 0, cantidadErrores: 2000, errores });
  assert.equal(fin.estado, "info");
  assert.equal(fin.hayErrores, true);
  assert.equal(fin.erroresOmitidos, 1950);

  const fallida = vistaResultadoImportacion({ estado: "FALLIDA", mensaje: "La importación se interrumpió: sin conexión", creados: 10, errores: [] });
  assert.equal(fallida.estado, "error");
  assert.match(fallida.titulo, /interrumpió/);
});
