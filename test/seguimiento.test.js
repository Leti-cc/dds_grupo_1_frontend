import assert from "node:assert/strict";
import { test } from "node:test";
import {
  leerNumeroSeguimiento,
  TEXTO_NUMERO_INVALIDO,
  textoDonacionInexistente,
  ultimaEntrega,
  vistaSeguimiento,
  vistaUbicacion,
} from "../src/lib/seguimiento.js";

test("el número de seguimiento es el número de donación: solo dígitos", () => {
  assert.deepEqual(leerNumeroSeguimiento("12"), { id: "12" });
  assert.deepEqual(leerNumeroSeguimiento("  #7 "), { id: "7" });
  assert.deepEqual(leerNumeroSeguimiento("007"), { id: "7" });
  assert.deepEqual(leerNumeroSeguimiento(""), { id: null });
  assert.deepEqual(leerNumeroSeguimiento(undefined), { id: null });
  for (const invalido of ["abc", "12a", "6727a1f0c2b1e45a9d3f0a11", "-3", "1.5", "0", "1".repeat(19)]) {
    assert.equal(leerNumeroSeguimiento(invalido).error, TEXTO_NUMERO_INVALIDO, invalido);
  }
});

test("el mensaje de donación inexistente nombra el número buscado", () => {
  assert.equal(textoDonacionInexistente("99999"), "No existe una donación con el número 99999.");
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
  assert.equal(mensajeErrorSeguimiento(error(404), "99999"), "No existe una donación con el número 99999.");
  assert.equal(mensajeErrorSeguimiento(error(400), "1"), TEXTO_NUMERO_INVALIDO);
  assert.match(mensajeErrorSeguimiento(error(0), "5"), /no está disponible/);
  for (const status of [401, 403, 500, 502]) {
    const mensaje = mensajeErrorSeguimiento(error(status), "5");
    assert.equal(mensaje, "No pudimos consultar la donación #5 en este momento. Probá de nuevo en unos minutos.");
    assert.doesNotMatch(mensaje, /internal/i);
  }
  assert.equal(
    mensajeErrorSeguimiento(error(429, { mensajeUsuario: "Demasiadas solicitudes. Esperá 5 segundos y volvé a intentar." }), "5"),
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
