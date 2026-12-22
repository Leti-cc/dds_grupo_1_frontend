import { randomBytes, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { KEYCLOAK_REDIRECT_URI, SOCIAL_LOGIN_PROVIDERS, SOCIAL_PROVIDER_NAMES } from "../src/config.js";
import { field, formErrorStatus, getRoleRoute } from "../src/lib/page-data.js";
import {
  CAMPOS_DONANTE_HUMANA,
  CAMPOS_DONANTE_JURIDICA,
  construirDonante,
  leerTipoDonante,
} from "../src/lib/ingreso-validacion.js";
import { opcionesGenero, opcionesTipoDocumento, opcionesTipoJuridica, resumenErrores } from "../src/lib/ingreso-vista.js";
import {
  datosDelFormulario,
  destinoTrasLogin,
  necesitaCompletarPerfil,
  URL_COMPLETAR_PERFIL,
} from "../src/lib/perfil-donante.js";
import { ApiError } from "../src/services/api-client.js";
import { authService, RegistrationError } from "../src/services/auth-service.js";
import { donatrackService } from "../src/services/donatrack-service.js";

const SOCIAL_PROVIDERS = SOCIAL_LOGIN_PROVIDERS.map((alias) => ({ alias, name: SOCIAL_PROVIDER_NAMES[alias] }));

const router = Router();

function formToken(req, key) {
  req.session.formTokens ??= {};
  req.session.formTokens[key] ??= randomBytes(32).toString("hex");
  return req.session.formTokens[key];
}

function hasValidFormToken(req, key) {
  const expected = req.session?.formTokens?.[key];
  const received = req.body?._csrf;
  if (typeof expected !== "string" || typeof received !== "string" || received.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

function renderLogin(req, res, extra = {}, status = 200) {
  res.status(status).render("login", {
    title: "Ingresar",
    authPage: true,
    csrfToken: formToken(req, "login"),
    socialProviders: SOCIAL_PROVIDERS,
    ...extra,
  });
}

const KEYCLOAK_UNAVAILABLE = "El servicio de autenticación no está disponible. Intentá de nuevo en unos minutos.";

/** Con la sesión ya iniciada, /login y /registro llevan al panel de la cuenta. */
function redirigirSiHaySesion(req, res) {
  const user = req.session?.user;
  if (!user) return false;
  res.redirect(getRoleRoute(user.role));
  return true;
}

router.get("/login", (req, res) => {
  if (redirigirSiHaySesion(req, res)) return;
  // Si entró a iniciar sesión por su cuenta, no vale un destino que quedó de un intento anterior.
  if (!req.query.volver) delete req.session.volverA;
  renderLogin(req, res);
});

// ?provider=google|github inicia el social login; sin proveedor se muestra el formulario de Keycloak.
router.get("/auth/start", async (req, res) => {
  try {
    return res.redirect(await authService.startLogin(req, { provider: req.query.provider }));
  } catch (error) {
    console.error("[auth] No se pudo iniciar el login OIDC:", error.message);
    return renderLogin(req, res, { authError: KEYCLOAK_UNAVAILABLE }, 503);
  }
});

function renderRegistration(req, res, extra = {}, status = 200) {
  res.status(status).render("register", { title: "Registrar entidad", authPage: true, csrfToken: formToken(req, "register"), ...extra });
}

/**
 * Paso del asistente donde está el problema, para volver a mostrarlo al re-renderizar: el
 * correo y la contraseña están en el paso 2; el resto de los datos, en el 1 y el 3.
 */
export function pasoConError(values, password, passwordConfirmation) {
  const paso1 = values.razonSocial.length >= 3 && values.razonSocial.length <= 120
    && ["ESCUELARURAL", "COMEDOR", "ESPACIOTUTORIA"].includes(values.tipoEntidad)
    && /^[0-9-]{11,13}$/.test(values.cuit) && /^\d{11}$/.test(values.cuit.replace(/-/g, ""))
    && values.direccion.length >= 5 && values.direccion.length <= 200;
  if (!paso1) return 1;
  const paso2 = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) && values.email.length <= 254
    && password.length >= 8 && password.length <= 128 && password === passwordConfirmation;
  if (!paso2) return 2;
  const paso3 = values.representanteNombre.length >= 2 && values.representanteNombre.length <= 80
    && values.representanteApellido.length >= 2 && values.representanteApellido.length <= 80;
  return paso3 ? null : 3;
}

/**
 * Mensaje del error de registro. Los RegistrationError y los 4xx de Donaciones ya explican la
 * causa (correo repetido, CUIT inválido, registro sin configurar): se muestran tal cual.
 */
export function mensajeErrorRegistro(error) {
  if (error instanceof RegistrationError) return error.message;
  if (error instanceof ApiError) {
    if (error.status === 0) return "El servicio de donaciones no está disponible. Intentá de nuevo en unos minutos.";
    if (error.status >= 400 && error.status < 500) {
      // El ErrorDTO de Donaciones trae el texto en "mensaje"; api-client.js no lo lee.
      const mensaje = typeof error.data?.mensaje === "string" ? error.data.mensaje.trim() : "";
      return mensaje || error.mensajeUsuario || error.message;
    }
  }
  return "No pudimos registrar la entidad. Intentá nuevamente.";
}

/** Los errores de la cuenta (correo repetido) se corrigen en el paso 2; el resto, al confirmar. */
function pasoDelErrorDeRegistro(error) {
  return error instanceof RegistrationError && /correo|cuenta|contraseña/i.test(error.message) ? 2 : 4;
}

router.get("/registro", (req, res) => {
  if (redirigirSiHaySesion(req, res)) return;
  renderRegistration(req, res);
});

router.post("/registro", async (req, res) => {
  if (!hasValidFormToken(req, "register")) return renderRegistration(req, res, { error: "La sesión del formulario venció. Recargá la página e intentá de nuevo." }, 403);
  const values = {
    razonSocial: field(req.body, "razonSocial"),
    tipoEntidad: field(req.body, "tipoEntidad"),
    cuit: field(req.body, "cuit"),
    direccion: field(req.body, "direccion"),
    email: field(req.body, "email"),
    representanteNombre: field(req.body, "representanteNombre"),
    representanteApellido: field(req.body, "representanteApellido"),
  };
  const password = String(req.body?.password ?? "");
  const passwordConfirmation = String(req.body?.passwordConfirmation ?? "");
  const tipos = new Set(["ESCUELARURAL", "COMEDOR", "ESPACIOTUTORIA"]);
  const valid = values.razonSocial.length >= 3 && values.razonSocial.length <= 120
    && tipos.has(values.tipoEntidad) && /^[0-9-]{11,13}$/.test(values.cuit)
    && /^\d{11}$/.test(values.cuit.replace(/-/g, ""))
    && values.direccion.length >= 5 && values.direccion.length <= 200
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) && values.email.length <= 254
    && values.representanteNombre.length >= 2 && values.representanteNombre.length <= 80
    && values.representanteApellido.length >= 2 && values.representanteApellido.length <= 80
    && password.length >= 8 && password.length <= 128
    && password === passwordConfirmation;
  if (!valid) {
    const error = password !== passwordConfirmation
      ? "Las contraseñas no coinciden."
      : "Revisá los datos obligatorios del formulario.";
    return renderRegistration(req, res, { values, error, pasoInicial: pasoConError(values, password, passwordConfirmation) ?? 1 }, 422);
  }

  let keycloakUserId;
  try {
    keycloakUserId = await authService.registerEntityAccount({
      email: values.email,
      password,
      firstName: values.representanteNombre,
      lastName: values.representanteApellido,
    });
    await donatrackService.createEntity(req, {
      tipoEntidad: values.tipoEntidad,
      direccion: values.direccion,
      keycloakUserId,
      organizacion: {
        razonSocial: values.razonSocial,
        cuit: values.cuit.replace(/\D/g, ""),
        representantes: [{
          nombre: values.representanteNombre,
          apellido: values.representanteApellido,
          contacto: { medio: "MAIL", valor: values.email },
        }],
      },
    });
    delete req.session.formTokens.register;
    return renderRegistration(req, res, { registered: true });
  } catch (error) {
    if (keycloakUserId) {
      try {
        await authService.deleteRegisteredAccount(keycloakUserId);
      } catch (cleanupError) {
        console.error("[auth] No se pudo compensar la cuenta de registro:", cleanupError.message);
      }
    }
    if (!(error instanceof RegistrationError) && !(error instanceof ApiError)) {
      console.error("[auth] Error inesperado al registrar la entidad:", error);
    }
    return renderRegistration(
      req,
      res,
      { values, error: mensajeErrorRegistro(error), pasoInicial: pasoDelErrorDeRegistro(error) },
      formErrorStatus(error),
    );
  }
});

router.post("/login", async (req, res) => {
  if (!hasValidFormToken(req, "login")) {
    return renderLogin(req, res, { authError: "La sesión del formulario venció. Recargá la página e intentá de nuevo." }, 403);
  }
  try {
    return res.redirect(await authService.startLogin(req, { provider: field(req.body, "provider") }));
  } catch (error) {
    console.error("[auth] No se pudo iniciar el login OIDC:", error.message);
    return renderLogin(req, res, { authError: KEYCLOAK_UNAVAILABLE }, 503);
  }
});

class LinkError extends Error {}

/**
 * Asocia la cuenta de Keycloak con su registro en el Servicio de Donaciones. Las rutas de entidad y de
 * donante leen entidadId/donanteId de la sesión, así que sin este paso no ven sus datos.
 */
async function linkDomainAccount(req, user) {
  if (user.role === "ENTIDAD") {
    try {
      const entity = await donatrackService.getEntityByIdentity(req, user.id);
      req.session.user.entidadId = entity.id;
    } catch (error) {
      if (error.status === 404) {
        throw new LinkError("Tu cuenta no está asociada a ninguna entidad beneficiaria. Contactá a la administración.");
      }
      throw error;
    }
  } else if (user.role === "DONANTE") {
    try {
      const donor = await donatrackService.getDonorByIdentity(req, user.id);
      guardarDonanteEnSesion(req, donor);
    } catch (error) {
      // Un donante nuevo por social login todavía no tiene registro: se le pide completar el perfil.
      if (error.status !== 404) throw error;
      req.session.user.perfilPendiente = true;
    }
  }
}

function guardarDonanteEnSesion(req, donor) {
  req.session.user.donanteId = donor.id;
  delete req.session.user.perfilPendiente;
}

router.get("/auth/callback", async (req, res) => {
  // completeLogin crea una sesión nueva: el destino pendiente se lee antes.
  const volverA = req.session?.volverA;
  let user;
  try {
    user = await authService.completeLogin(req, new URL(req.originalUrl, new URL(KEYCLOAK_REDIRECT_URI).origin));
  } catch (error) {
    console.error("[auth] Callback OIDC rechazado:", error.message);
    for (const key of ["accessToken", "refreshToken", "idToken", "accessTokenExpiresAt", "user", "oidcLogin"]) {
      delete req.session?.[key];
    }
    const authError = /rol habilitado/.test(error.message)
      ? "Tu cuenta no tiene un perfil habilitado en DonaTrack. Contactá a la administración."
      : "No pudimos validar el inicio de sesión. Intentá de nuevo.";
    return renderLogin(req, res, { authError }, 401);
  }

  try {
    await linkDomainAccount(req, user);
    // Si antes tiene que completar el perfil, el destino queda guardado para cuando termine.
    if (necesitaCompletarPerfil(req.session.user)) req.session.volverA = volverA;
    return res.redirect(destinoTrasLogin(req.session.user, volverA));
  } catch (error) {
    console.error("[auth] No se pudo vincular la cuenta con Donaciones:", error.message);
    const logoutUrl = await authService.logout(req);
    const authError = error instanceof LinkError
      ? error.message
      : "No pudimos cargar los datos de tu cuenta. Verificá que el Servicio de Donaciones esté iniciado.";
    // La sesión local se destruyó; se muestra el error sin redirigir para no perder el mensaje.
    return res.status(error instanceof LinkError ? 403 : 503).render("login", {
      title: "Ingresar",
      authPage: true,
      socialProviders: SOCIAL_PROVIDERS,
      authError,
      ssoLogoutUrl: logoutUrl === "/" ? undefined : logoutUrl,
    });
  }
});

/* ---------- Completar perfil (primer ingreso con Google) ---------- */

function renderCompletarPerfil(req, res, { tipo = "HUMANA", valores = {}, errores = {}, errorGeneral } = {}, status = 200) {
  const esJuridica = tipo === "JURIDICA";
  const user = req.session.user;
  res.status(status).render("completar-perfil", {
    title: "Completá tu perfil",
    csrfToken: formToken(req, "perfil"),
    esHumana: !esJuridica,
    esJuridica,
    email: user.email,
    nombreSugerido: user.nombre,
    valores,
    errores,
    errorGeneral,
    resumen: resumenErrores(errores, esJuridica ? CAMPOS_DONANTE_JURIDICA : CAMPOS_DONANTE_HUMANA),
    generos: opcionesGenero(valores.genero ?? ""),
    tiposDocumento: opcionesTipoDocumento(valores.tipoDocumento),
    tiposJuridica: opcionesTipoJuridica(valores.tipoPersonaJuridica ?? "EMPRESA"),
  });
}

/** Solo entra quien inició sesión como donante y todavía no tiene registro en Donaciones. */
function soloPerfilPendiente(req, res, next) {
  const user = req.session?.user;
  if (!user || !req.session.accessToken) {
    req.flash({ type: "info", toast: "Iniciá sesión para completar tu perfil." });
    return res.redirect("/login");
  }
  if (!necesitaCompletarPerfil(user)) return res.redirect(getRoleRoute(user.role));
  return next();
}

router.get(URL_COMPLETAR_PERFIL, soloPerfilPendiente, (req, res) => {
  const tipo = leerTipoDonante(req.query.tipo);
  // Prellenado con el nombre que informa Google ("Ana Pérez" → nombre "Ana", apellido "Pérez").
  const [nombre = "", ...resto] = String(req.session.user.nombre ?? "").split(" ");
  renderCompletarPerfil(req, res, { tipo, valores: tipo === "HUMANA" ? { nombre, apellido: resto.join(" ") } : {} });
});

router.post(URL_COMPLETAR_PERFIL, soloPerfilPendiente, async (req, res) => {
  if (!hasValidFormToken(req, "perfil")) {
    return renderCompletarPerfil(req, res, { errorGeneral: "La sesión del formulario venció. Recargá la página e intentá de nuevo." }, 403);
  }
  const { donante, errores, valores } = construirDonante(datosDelFormulario(req.body, req.session.user));
  if (!donante) {
    return renderCompletarPerfil(req, res, { tipo: valores.tipo, valores, errores }, 422);
  }
  try {
    const creado = await donatrackService.registerOwnDonor(req, donante);
    guardarDonanteEnSesion(req, creado);
  } catch (error) {
    // 409: ya existe (por ejemplo, otra pestaña lo creó recién). Se vuelve a vincular en vez de fallar.
    if (error.status === 409) {
      try {
        guardarDonanteEnSesion(req, await donatrackService.getDonorByIdentity(req, req.session.user.id));
      } catch {
        return renderCompletarPerfil(req, res, { tipo: valores.tipo, valores, errores: {},
          errorGeneral: error.mensajeUsuario || "Ya existe un donante con ese correo. Contactá a la administración." }, 409);
      }
    } else {
      console.error("[auth] No se pudo registrar el perfil de donante:", error.message);
      return renderCompletarPerfil(req, res, { tipo: valores.tipo, valores, errores: {},
        errorGeneral: error.mensajeUsuario || "No pudimos guardar tu perfil. Intentá de nuevo." }, formErrorStatus(error));
    }
  }
  delete req.session.formTokens?.perfil;
  req.flash({ type: "success", toast: "¡Listo! Tu perfil de donante quedó registrado." });
  const { volverA } = req.session;
  delete req.session.volverA;
  return res.redirect(destinoTrasLogin(req.session.user, volverA));
});

router.post("/logout", async (req, res) => {
  const redirectTo = await authService.logout(req);
  res.clearCookie("donatrack.sid");
  res.redirect(redirectTo);
});

export default router;
