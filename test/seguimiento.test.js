import assert from "node:assert/strict";
import { test } from "node:test";
import {
  leerCodigoSeguimiento,
  TEXTO_CODIGO_INVALIDO,
  TEXTO_NUMERO_OBSOLETO,
  textoCodigoInexistente,
  ultimaEntrega,
  vistaMisDonacionesSeguimiento,
  vistaSeguimiento,
  vistaUbicacion,
} from "../src/lib/seguimiento.js";

test("el código de seguimiento acepta minúsculas, espacios y guiones", () => {
  assert.deepEqual(leerCodigoSeguimiento("K7Q2M9XD4P"), { codigo: "K7Q2M9XD4P" });
  assert.deepEqual(leerCodigoSeguimiento("  k7q2-m9xd 4p "), { codigo: "K7Q2M9XD4P" });
  assert.deepEqual(leerCodigoSeguimiento(""), { codigo: null });
  assert.deepEqual(leerCodigoSeguimiento(undefined), { codigo: null });
});

test("un código mal formado o con caracteres ambiguos se rechaza", () => {
  // Muy corto, muy largo, con 0/O/1/I/L (no los genera el backend) o con símbolos.
  for (const invalido of ["K7Q2M9", "K7Q2M9XD4PA", "K7Q2M9XD40", "K7Q2M9XD4O", "K7Q2M9XD41", "K7Q2M9XD4L", "K7Q2M9XD4!"]) {
    assert.equal(leerCodigoSeguimiento(invalido).error, TEXTO_CODIGO_INVALIDO, invalido);
  }
});

test("el número de donación ya no sirve para el seguimiento: se explica por qué", () => {
  for (const numero of ["12", "#7", " 007 "]) {
    assert.equal(leerCodigoSeguimiento(numero).error, TEXTO_NUMERO_OBSOLETO, numero);
  }
});

test("el mensaje de donación inexistente nombra el código buscado", () => {
  assert.equal(textoCodigoInexistente("K7Q2M9XD4P"), "No existe una donación con el código K7Q2M9XD4P.");
});

test("la lista del donante solo trae las donaciones en curso, con su link de seguimiento", () => {
  const lista = vistaMisDonacionesSeguimiento([
    { id: 3, estado: "EN_TRASLADO", codigoSeguimiento: "AAAAAAAAAA", descripcion: "Sillas", fechaIngreso: "2026-11-03T09:00:00" },
    { id: 2, estado: "ENTREGADA", codigoSeguimiento: "BBBBBBBBBB" },
    { id: 1, estado: "VENCIDA", codigoSeguimiento: "CCCCCCCCCC" },
    { id: 4, estado: "EN_DEPOSITO", codigoSeguimiento: null },
  ]);
  assert.deepEqual(lista.map((fila) => fila.codigo), ["AAAAAAAAAA"]);
  assert.equal(lista[0].href, "/seguimiento?codigo=AAAAAAAAAA");
  assert.equal(lista[0].estado.texto, "En camino");
  assert.deepEqual(vistaMisDonacionesSeguimiento(null), []);
});

test("de varias entregas de una donación se queda con la más reciente", () => {
  const vieja = { id: "a", estado: "NO_RECIBIDA", fechaCreacion: "2026-11-01T10:00:00" };
  const nueva = { id: "b", estado: "EN_TRASLADO", fechaCreacion: "2026-11-03T10:00:00" };
  assert.equal(ultimaEntrega([nueva, vieja]), nueva);
  assert.equal(ultimaEntrega([vieja, nueva]), nueva);
  assert.equal(ultimaEntrega([]), null);
  assert.equal(ultimaEntrega(null), null);
});

const DONACION = {
  id: 12,
  estado: "EN_TRASLADO",
  descripcion: "Sillas",
  subcategoriaNombre: "Mobiliario",
  entidadNombre: "Comedor Norte",
  donanteNombre: "Ana Pérez",
  cantidadTotal: 6,
  fechaIngreso: "2026-11-01T09:00:00",
};

test("con la donación en camino muestra el mapa del camión", () => {
  const entrega = {
    id: "e1",
    estado: "EN_TRASLADO",
    patenteCamion: "AB123CD",
    historial: [{ estado: "PENDIENTE", fecha: "2026-11-02T08:00:00" }, { estado: "EN_TRASLADO", fecha: "2026-11-02T10:30:00" }],
  };
  const vista = vistaSeguimiento(DONACION, entrega);
  assert.deepEqual(vista.mapa, { entregaId: "e1", patente: "AB123CD" });
  assert.equal(vista.estado.texto, "En camino");
  assert.equal(vista.entrega.camion, "AB123CD");
  assert.deepEqual(vista.entrega.historial.map((evento) => evento.estado), ["En el depósito", "En camino"]);
  assert.equal(vista.pasos.find((paso) => paso.situacion === "actual").texto, "En camino");
});

test("el seguimiento público no muestra datos de la persona donante", () => {
  const texto = JSON.stringify(vistaSeguimiento(DONACION, null));
  assert.ok(!texto.includes("Ana Pérez"));
});

test("sin traslado no hay mapa, aunque la entrega tenga camión", () => {
  const lista = { ...DONACION, estado: "LISTA_PARA_ENTREGAR" };
  const vista = vistaSeguimiento(lista, { id: "e1", estado: "PENDIENTE", patenteCamion: "AB123CD" });
  assert.equal(vista.mapa, null);
  assert.equal(vista.estado.texto, "Lista para entregar");
  assert.equal(vistaSeguimiento({ ...DONACION, estado: "ASIGNACION_REALIZADA", entidadNombre: null }).entidad, "Todavía sin asignar");
});

test("la ubicación del camión llega lista para el mapa", () => {
  const ahora = new Date("2026-11-02T10:35:00").getTime();
  assert.deepEqual(
    vistaUbicacion({ patente: "AB123CD", latitud: -34.6037, longitud: -58.3816, ultimaActualizacion: "2026-11-02T10:30:00" }, ahora),
    { disponible: true, patente: "AB123CD", latitud: -34.6037, longitud: -58.3816, actualizado: "hace 5 min" },
  );
  assert.deepEqual(vistaUbicacion({ patente: "AB123CD", latitud: null, longitud: null }), { disponible: false, patente: "AB123CD" });
});

test("los errores del seguimiento se explican, nunca muestran el texto técnico", async () => {
  const { mensajeErrorSeguimiento } = await import("../src/lib/seguimiento.js");
  const { ApiError } = await import("../src/services/api-client.js");
  const error = (status, extra = {}) => Object.assign(new ApiError("Internal Server Error", { status }), extra);
  assert.equal(mensajeErrorSeguimiento(error(404), "K7Q2M9XD4P"), "No existe una donación con el código K7Q2M9XD4P.");
  assert.equal(mensajeErrorSeguimiento(error(400), "K7Q2M9XD4P"), TEXTO_CODIGO_INVALIDO);
  assert.match(mensajeErrorSeguimiento(error(0), "K7Q2M9XD4P"), /no está disponible/);
  for (const status of [401, 403, 500, 502]) {
    const mensaje = mensajeErrorSeguimiento(error(status), "K7Q2M9XD4P");
    assert.equal(mensaje, "No pudimos consultar la donación en este momento. Probá de nuevo en unos minutos.");
    assert.doesNotMatch(mensaje, /internal/i);
  }
  assert.equal(
    mensajeErrorSeguimiento(error(429, { mensajeUsuario: "Demasiadas solicitudes. Esperá 5 segundos y volvé a intentar." }), "K7Q2M9XD4P"),
    "Demasiadas solicitudes. Esperá 5 segundos y volvé a intentar.",
  );
});

test("los errores de GraphQL de Logística no muestran INTERNAL_ERROR", async () => {
  const { errorGraphQL } = await import("../src/services/logistica-client.js");
  assert.deepEqual(errorGraphQL({ message: "INTERNAL_ERROR for 3f2a-91", extensions: { classification: "INTERNAL_ERROR" } }, "No se pudo cargar la entrega."), {
    status: 500,
    mensajeUsuario: "No se pudo cargar la entrega.",
  });
  assert.deepEqual(errorGraphQL({ message: "Entrega no encontrada: x", extensions: { classification: "NOT_FOUND" } }, "fallback"), {
    status: 404,
    mensajeUsuario: "Entrega no encontrada: x",
  });
  assert.equal(errorGraphQL({ message: "INTERNAL_ERROR for abc" }, "fallback").mensajeUsuario, "fallback");
});

test("una entidad con sesión solo sigue las donaciones que tiene asignadas", async () => {
  const { errorSeguimientoEntidad, TEXTO_CODIGO_AJENO_ENTIDAD } = await import("../src/lib/seguimiento.js");
  // Visitante, donante o admin: sin restricción por entidad.
  assert.equal(errorSeguimientoEntidad(null, { entidadId: 9 }), null);
  // Entidad destino.
  assert.equal(errorSeguimientoEntidad({ entidadId: 4 }, { entidadId: 4 }), null);
  // Otra entidad, una donación todavía sin destino o una cuenta sin entidad asociada.
  assert.equal(errorSeguimientoEntidad({ entidadId: 4 }, { entidadId: 9 }), TEXTO_CODIGO_AJENO_ENTIDAD);
  assert.equal(errorSeguimientoEntidad({ entidadId: 4 }, { entidadId: null }), TEXTO_CODIGO_AJENO_ENTIDAD);
  assert.equal(errorSeguimientoEntidad({ entidadId: null }, { entidadId: null }), TEXTO_CODIGO_AJENO_ENTIDAD);
});
