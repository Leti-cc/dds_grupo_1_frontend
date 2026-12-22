// Validación de formularios con un solo formato en todo el sitio: el campo se resalta en rojo con el
// mensaje debajo y arriba del formulario aparece el aviso "Revisá estos datos para continuar:"
// (el mismo bloque que arma el servidor en views/partials/ingreso-errores.hbs).
// Reemplaza los globos nativos del navegador ("Completa este campo", "Please select one or more files").
// Un formulario con data-validacion-nativa queda con la validación del navegador.
// Un formulario con data-errores-solo-arriba (los "Ir a la página" de los paginados, que son una sola
// fila) marca el campo en rojo y muestra el mensaje solo en el aviso, sin repetirlo al lado del campo.

import { mensajeDeError } from "./validacion-mensajes.js";

const CAMPOS =
  'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea';
const ATRIBUTO_CLIENTE = "data-validacion-cliente";
let secuencia = 0;

function usaValidacionPropia(form) {
  return form instanceof HTMLFormElement && !form.hasAttribute("data-validacion-nativa");
}

function asegurarId(campo) {
  if (!campo.id) {
    secuencia += 1;
    campo.id = `campo-${campo.name || "sin-nombre"}-${secuencia}`.replace(/[^\w-]/g, "-");
  }
  return campo.id;
}

function etiquetaDe(campo) {
  let texto = "";
  const envolvente = campo.closest("label");
  if (envolvente) {
    texto = (envolvente.querySelector("span") ?? envolvente).textContent;
  } else if (campo.id) {
    texto = document.querySelector(`label[for="${CSS.escape(campo.id)}"]`)?.textContent ?? "";
  }
  if (!texto.trim()) {
    texto = campo.getAttribute("aria-label") ?? campo.closest("fieldset")?.querySelector("legend")?.textContent ?? "";
  }
  return texto.replace(/\*/g, "").replace(/\s+/g, " ").trim();
}

function mensajePara(campo) {
  return mensajeDeError(campo.validity, {
    etiqueta: etiquetaDe(campo),
    tipo: (campo.getAttribute("type") ?? "text").toLowerCase(),
    etiquetaHtml: campo.tagName.toLowerCase(),
    minLength: campo.minLength,
    maxLength: campo.maxLength,
    min: campo.min,
    max: campo.max,
    titulo: campo.title,
    mensajePropio: campo.dataset.error,
    mensajeNavegador: campo.validationMessage,
  });
}

function contenedorDe(campo) {
  return campo.closest(".field") ?? campo.parentElement;
}

function quitarDescripcion(campo, id) {
  const ids = (campo.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((x) => x && x !== id);
  if (ids.length) campo.setAttribute("aria-describedby", ids.join(" "));
  else campo.removeAttribute("aria-describedby");
}

/** Saca el error del campo (del navegador o del servidor) y su renglón en el aviso de arriba. */
function limpiarCampo(campo) {
  if (!campo.id) return;
  const idError = `${campo.id}-error`;
  document.getElementById(idError)?.remove();
  campo.removeAttribute("aria-invalid");
  quitarDescripcion(campo, idError);
  contenedorDe(campo)?.classList.remove("tiene-error");
  document.querySelectorAll(`.resumen-errores a[href="#${CSS.escape(campo.id)}"]`).forEach((link) => {
    const resumen = link.closest(".resumen-errores");
    link.closest("li")?.remove();
    if (resumen && !resumen.querySelector("li")) resumen.remove();
  });
}

function marcarCampo(campo, mensaje, { conMensaje = true } = {}) {
  const id = asegurarId(campo);
  limpiarCampo(campo);
  if (!conMensaje) {
    contenedorDe(campo)?.classList.add("tiene-error");
    campo.setAttribute("aria-invalid", "true");
    return;
  }
  const error = document.createElement(campo.closest("label") ? "span" : "p");
  error.className = "field-error";
  error.id = `${id}-error`;
  error.setAttribute(ATRIBUTO_CLIENTE, "");
  error.textContent = mensaje;
  const contenedor = contenedorDe(campo);
  contenedor.classList.add("tiene-error");
  contenedor.append(error);
  campo.setAttribute("aria-invalid", "true");
  const descripcion = (campo.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  campo.setAttribute("aria-describedby", [...descripcion, error.id].join(" "));
}

/** El aviso de un formulario: adentro, o justo antes (como lo deja el partial del servidor). */
function resumenDe(form) {
  return (
    form.querySelector(".resumen-errores") ??
    form.parentElement?.querySelector(":scope > .resumen-errores") ??
    null
  );
}

function mostrarResumen(form, errores, { enfocar }) {
  resumenDe(form)?.remove();
  if (!errores.length) return;
  const resumen = document.createElement("div");
  resumen.className = "notice notice-error resumen-errores";
  resumen.setAttribute("role", "alert");
  resumen.tabIndex = -1;
  if (!document.getElementById("resumen-errores")) resumen.id = "resumen-errores";
  const titulo = document.createElement("strong");
  titulo.textContent = "Revisá estos datos para continuar:";
  const lista = document.createElement("ul");
  for (const { id, mensaje } of errores) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `#${id}`;
    link.textContent = mensaje;
    item.append(link);
    lista.append(item);
  }
  resumen.append(titulo, lista);
  form.prepend(resumen);
  if (enfocar) resumen.focus();
}

function estaOculto(campo) {
  return Boolean(campo.closest("[hidden]"));
}

/**
 * Valida los campos de un contenedor (un formulario o un paso de él) y muestra los errores con el formato
 * del sitio. Devuelve true si todo está bien.
 * @param {HTMLElement} contenedor
 * @param {{ form?: HTMLFormElement, incluirOcultos?: boolean }} opciones
 */
export function validarCampos(contenedor, { form, incluirOcultos = false } = {}) {
  const formulario = form ?? (contenedor instanceof HTMLFormElement ? contenedor : contenedor.closest("form"));
  const campos = [...contenedor.querySelectorAll(CAMPOS)].filter(
    (campo) => campo.willValidate && (incluirOcultos || !estaOculto(campo)),
  );
  // Los errores que puso el navegador en un intento anterior se recalculan.
  campos.forEach((campo) => {
    const errorPrevio = campo.id ? document.getElementById(`${campo.id}-error`) : null;
    if (errorPrevio?.hasAttribute(ATRIBUTO_CLIENTE) || (!errorPrevio && campo.getAttribute("aria-invalid") === "true")) {
      limpiarCampo(campo);
    }
  });

  const conMensaje = !formulario?.hasAttribute("data-errores-solo-arriba");
  const errores = [];
  const radiosVistos = new Set();
  for (const campo of campos) {
    if (campo.checkValidity()) continue;
    if (campo.type === "radio") {
      if (radiosVistos.has(campo.name)) continue;
      radiosVistos.add(campo.name);
    }
    const mensaje = mensajePara(campo);
    marcarCampo(campo, mensaje, { conMensaje });
    errores.push({ id: campo.id, mensaje });
  }
  if (formulario) mostrarResumen(formulario, errores, { enfocar: true });
  return errores.length === 0;
}

/** Arma el aviso de arriba con los errores por campo que mandó el servidor, si la vista no lo trae. */
function resumirErroresDelServidor(form) {
  if (resumenDe(form)) return;
  const errores = [...form.querySelectorAll(".field-error")]
    .filter((error) => !error.hidden && error.textContent.trim() && error.id.endsWith("-error"))
    .map((error) => ({ id: error.id.slice(0, -"-error".length), mensaje: error.textContent.trim() }))
    .filter(({ id }) => document.getElementById(id));
  if (errores.length) mostrarResumen(form, errores, { enfocar: false });
}

function prepararFormularios(raiz = document) {
  raiz.querySelectorAll("form").forEach((form) => {
    if (!usaValidacionPropia(form)) return;
    form.noValidate = true;
    resumirErroresDelServidor(form);
  });
}

// Fase de captura: corre antes que los listeners que ponen "Guardando…" o muestran el skeleton.
document.addEventListener(
  "submit",
  (evento) => {
    const form = evento.target;
    if (!usaValidacionPropia(form) || evento.submitter?.formNoValidate) return;
    if (!validarCampos(form, { form })) {
      evento.preventDefault();
      evento.stopImmediatePropagation();
    }
  },
  true,
);

// Formularios que se agregan después de cargar (paneles por fetch): se les apaga el globo nativo antes
// de que el click en "Enviar" dispare la validación del navegador.
document.addEventListener(
  "click",
  (evento) => {
    const boton = evento.target.closest?.('button[type="submit"], button:not([type]), input[type="submit"]');
    const form = boton?.form;
    if (form && usaValidacionPropia(form)) form.noValidate = true;
  },
  true,
);

// Corregir un campo saca su error al momento.
function alEditar(evento) {
  const campo = evento.target;
  if (campo.matches?.(CAMPOS) && campo.getAttribute("aria-invalid") === "true") {
    limpiarCampo(campo);
  }
}
document.addEventListener("input", alEditar);
document.addEventListener("change", alEditar);

// Los links del aviso llevan al campo y le dan el foco.
document.addEventListener("click", (evento) => {
  const link = evento.target.closest?.('.resumen-errores a[href^="#"]');
  if (!link) return;
  const campo = document.getElementById(decodeURIComponent(link.hash.slice(1)));
  if (!campo) return;
  evento.preventDefault();
  campo.scrollIntoView({ block: "center" });
  campo.focus({ preventScroll: true });
});

// Campos con data-solo-digitos (los "Ir a la página"): no dejan escribir ni pegar nada que no sea un
// dígito. Un input type="number" acepta "e", "+", "-", "." y "," porque son parte de un número válido.
const SOLO_DIGITOS = "input[data-solo-digitos]";
document.addEventListener("keydown", (evento) => {
  if (!evento.target.matches?.(SOLO_DIGITOS)) return;
  if (evento.ctrlKey || evento.metaKey || evento.altKey || evento.key.length !== 1) return;
  if (!/\d/.test(evento.key)) evento.preventDefault();
});
document.addEventListener("beforeinput", (evento) => {
  if (!evento.target.matches?.(SOLO_DIGITOS)) return;
  if (evento.data && /\D/.test(evento.data)) evento.preventDefault();
});
document.addEventListener("paste", (evento) => {
  const campo = evento.target;
  if (!campo.matches?.(SOLO_DIGITOS)) return;
  const texto = evento.clipboardData?.getData("text") ?? "";
  if (/\D/.test(texto.trim())) {
    evento.preventDefault();
    const digitos = texto.replace(/\D/g, "");
    if (digitos) {
      campo.value = digitos;
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
});

prepararFormularios();
