import { test } from "node:test";
import assert from "node:assert/strict";
import { mensajeDeError } from "../public/js/validacion-mensajes.js";

test("campo obligatorio vacío: nombra el campo según su tipo", () => {
  assert.equal(mensajeDeError({ valueMissing: true }, { etiqueta: "Rubro" }), 'Completá "Rubro".');
  assert.equal(
    mensajeDeError({ valueMissing: true }, { etiqueta: "Tipo de organización", etiquetaHtml: "select" }),
    'Elegí una opción en "Tipo de organización".',
  );
  assert.equal(
    mensajeDeError({ valueMissing: true }, { etiqueta: "Fotos de la donación", tipo: "file" }),
    'Elegí al menos un archivo en "Fotos de la donación".',
  );
  assert.equal(mensajeDeError({ valueMissing: true }, {}), "Completá este campo.");
});

test("el mensaje propio del campo (data-error) tiene prioridad", () => {
  assert.equal(
    mensajeDeError({ valueMissing: true }, { tipo: "file", mensajePropio: "Subí al menos una foto de la donación." }),
    "Subí al menos una foto de la donación.",
  );
});

test("formato, largo y rango", () => {
  assert.match(mensajeDeError({ typeMismatch: true }, { tipo: "email" }), /correo electrónico válido/);
  assert.equal(
    mensajeDeError({ tooShort: true }, { etiqueta: "Contraseña", minLength: 8 }),
    '"Contraseña" debe tener al menos 8 caracteres.',
  );
  assert.equal(
    mensajeDeError({ rangeUnderflow: true }, { etiqueta: "Cantidad", min: "1" }),
    '"Cantidad" tiene que ser como mínimo 1.',
  );
  assert.equal(
    mensajeDeError({ patternMismatch: true }, { etiqueta: "CUIT", titulo: "El CUIT debe tener 11 números." }),
    "El CUIT debe tener 11 números.",
  );
});

test("un error propio de setCustomValidity se muestra tal cual", () => {
  assert.equal(
    mensajeDeError({ customError: true }, { mensajeNavegador: "Las contraseñas no coinciden." }),
    "Las contraseñas no coinciden.",
  );
});
