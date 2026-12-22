// Primer ingreso con una red social (Google): Keycloak ya creó la cuenta con rol DONANTE, pero en el
// Servicio de Donaciones todavía no hay un donante asociado. Hasta que complete el perfil no tiene donanteId
// y se lo manda a /completar-perfil. Funciones puras: se prueban en test/perfil-donante.test.js.

import { getRoleRoute } from "./page-data.js";

export const URL_COMPLETAR_PERFIL = "/completar-perfil";

/** Donante logueado al que le falta el registro en Donaciones. */
export function necesitaCompletarPerfil(user) {
  return Boolean(user?.perfilPendiente) && user?.role === "DONANTE" && !user?.donanteId;
}

/**
 * A dónde redirigir apenas termina el callback del login: a la página que había pedido sin sesión
 * (volverA, ver requireSesion) o, si no había ninguna, al panel de su rol.
 */
export function destinoTrasLogin(user, volverA) {
  return necesitaCompletarPerfil(user) ? URL_COMPLETAR_PERFIL : (volverA ?? getRoleRoute(user?.role));
}

/**
 * Body del formulario + email de la sesión. El email lo pone el servidor (sale del token de Keycloak),
 * nunca el navegador: el backend igual lo ignora y usa el del token, pero así la validación del front
 * (construirDonante exige email) y lo que se muestra coinciden con lo que se guarda.
 */
export function datosDelFormulario(body, user) {
  return { ...body, email: user?.email ?? "" };
}
