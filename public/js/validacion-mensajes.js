// Mensajes en castellano para la validación de formularios del navegador.
// Sin DOM: recibe el ValidityState (o un objeto con las mismas claves) y los datos del campo,
// así se puede testear con node --test.

function nombreDelCampo(etiqueta) {
  return etiqueta ? `"${etiqueta}"` : "Este campo";
}

/**
 * @param {Partial<ValidityState>} validez
 * @param {{ etiqueta?: string, tipo?: string, etiquetaHtml?: string, minLength?: number, maxLength?: number,
 *           min?: string, max?: string, titulo?: string, mensajePropio?: string, mensajeNavegador?: string }} campo
 */
export function mensajeDeError(validez, campo = {}) {
  const { etiqueta = "", tipo = "text", etiquetaHtml = "input" } = campo;
  const nombre = nombreDelCampo(etiqueta);

  if (campo.mensajePropio) return campo.mensajePropio;
  // setCustomValidity (por ejemplo, "Las contraseñas no coinciden.") ya viene redactado.
  if (validez.customError && campo.mensajeNavegador) return campo.mensajeNavegador;

  if (validez.valueMissing) {
    if (tipo === "file") return etiqueta ? `Elegí al menos un archivo en "${etiqueta}".` : "Elegí al menos un archivo.";
    if (tipo === "checkbox") return etiqueta ? `Marcá "${etiqueta}" para continuar.` : "Marcá esta opción para continuar.";
    if (tipo === "radio" || etiquetaHtml === "select") {
      return etiqueta ? `Elegí una opción en "${etiqueta}".` : "Elegí una opción.";
    }
    return etiqueta ? `Completá "${etiqueta}".` : "Completá este campo.";
  }
  if (validez.typeMismatch) {
    if (tipo === "email") return "Ingresá un correo electrónico válido (por ejemplo, nombre@dominio.com).";
    if (tipo === "url") return "Ingresá una dirección web válida (por ejemplo, https://sitio.com).";
    return `${nombre} no tiene un formato válido.`;
  }
  if (validez.tooShort) return `${nombre} debe tener al menos ${campo.minLength} caracteres.`;
  if (validez.tooLong) return `${nombre} no puede tener más de ${campo.maxLength} caracteres.`;
  if (validez.badInput) return `${nombre} tiene que ser un número.`;
  if (validez.rangeUnderflow) return `${nombre} tiene que ser como mínimo ${campo.min}.`;
  if (validez.rangeOverflow) return `${nombre} tiene que ser como máximo ${campo.max}.`;
  if (validez.stepMismatch) return `${nombre} no tiene un valor válido.`;
  if (validez.patternMismatch) return campo.titulo || `${nombre} no tiene el formato esperado.`;
  return campo.mensajeNavegador || `Revisá ${etiqueta ? `"${etiqueta}"` : "este campo"}.`;
}
