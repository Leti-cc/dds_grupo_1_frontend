// Patentes de cualquier país (ABC123, AB123CD, ABC1D23, ABCD123, 1234ABC, ...): de 4 a 10 letras y
// números, con al menos una letra y un número. Es la misma regla que valida el Servicio de Logística.
export const PATRON_PATENTE = /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{4,10}$/;

/** Mayúsculas y sin espacios, guiones ni puntos: "ab-123 cd" queda "AB123CD". */
export const normalizarPatente = (texto) => String(texto ?? "").toUpperCase().replace(/[\s.-]/g, "");

const CAMPOS_NUMERICOS = [
  ["capacidadCarga", "la capacidad de carga"],
  ["capacidadVolumen", "el volumen"],
  ["altura", "la altura"],
];

const leer = (body, campo) => String(body?.[campo] ?? "").trim();

/**
 * Valida el formulario de camión del lado del servidor.
 * En la edición se pasa { patente }: sale de la URL y no se valida ni se toma del body.
 *
 * @returns {{ datos: object, errores: object, valores: object, valido: boolean }}
 *   datos es el body para la API; valores, lo cargado, para volver a mostrarlo.
 */
export function validarCamion(body, { patente } = {}) {
  const errores = {};
  const patenteFinal = patente ?? normalizarPatente(leer(body, "patente"));
  const valores = { patente: patenteFinal };
  const datos = { patente: patenteFinal };

  if (patente === undefined) {
    if (!patenteFinal) {
      errores.patente = "Ingresá la patente.";
    } else if (!PATRON_PATENTE.test(patenteFinal)) {
      errores.patente = "Usá de 4 a 10 letras y números, con al menos una letra y un número.";
    }
  }

  for (const [campo, etiqueta] of CAMPOS_NUMERICOS) {
    const texto = leer(body, campo);
    const numero = Number(texto);
    valores[campo] = texto;
    datos[campo] = numero;
    if (!texto) {
      errores[campo] = `Ingresá ${etiqueta}.`;
    } else if (!Number.isFinite(numero) || numero <= 0) {
      errores[campo] = `Ingresá ${etiqueta} con un número mayor que 0.`;
    }
  }

  return { datos, errores, valores, valido: Object.keys(errores).length === 0 };
}
