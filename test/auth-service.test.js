import test from "node:test";
import assert from "node:assert/strict";
import { userFromClaims } from "../src/services/auth-service.js";

test("construye una sesión de entidad a partir de claims validados", () => {
  assert.deepEqual(userFromClaims({
    sub: "user-1",
    preferred_username: "entidad-demo",
    email: "entidad@donatrack.local",
    name: "Entidad Demo",
    roles: ["default-roles-donatrack", "ENTIDAD"],
  }), {
    id: "user-1",
    username: "entidad-demo",
    email: "entidad@donatrack.local",
    nombre: "Entidad Demo",
    role: "ENTIDAD",
  });
});

test("prioriza ADMIN si una cuenta tiene más de un rol", () => {
  assert.equal(userFromClaims({ roles: ["DONANTE", "ADMIN"] }).role, "ADMIN");
});

test("rechaza cuentas sin un rol de DonaTrack", () => {
  assert.throws(
    () => userFromClaims({ roles: ["offline_access"] }),
    /no tiene un rol habilitado/,
  );
});

test("renueva el token solo cuando está por vencer", async () => {
  const { needsRefresh } = await import("../src/services/auth-service.js");
  const ahora = 1_000_000;
  assert.equal(needsRefresh({ accessToken: "t", accessTokenExpiresAt: ahora + 120_000 }, ahora), false);
  assert.equal(needsRefresh({ accessToken: "t", accessTokenExpiresAt: ahora + 10_000 }, ahora), true);
  assert.equal(needsRefresh({ accessToken: "t", accessTokenExpiresAt: ahora - 1 }, ahora), true);
  assert.equal(needsRefresh({}, ahora), false);
  assert.equal(needsRefresh(undefined, ahora), false);
});

test("solo acepta proveedores de social login conocidos", async () => {
  const { leerProveedoresSociales } = await import("../src/config.js");
  assert.deepEqual(leerProveedoresSociales(" Google, github,google, evil.com "), ["google", "github"]);
  assert.deepEqual(leerProveedoresSociales(""), []);
  assert.deepEqual(leerProveedoresSociales(undefined), []);
});

test("el registro vuelve al paso donde está el error", async () => {
  const { pasoConError } = await import("../routes/auth.js");
  const valores = {
    razonSocial: "Comedor Norte",
    tipoEntidad: "COMEDOR",
    cuit: "30-12345678-9",
    direccion: "Av. Siempre Viva 123",
    email: "contacto@comedor.org",
    representanteNombre: "Ana",
    representanteApellido: "Pérez",
  };
  assert.equal(pasoConError(valores, "secreta123", "secreta123"), null);
  assert.equal(pasoConError(valores, "secreta123", "otra-cosa"), 2);
  assert.equal(pasoConError({ ...valores, cuit: "123" }, "secreta123", "secreta123"), 1);
  assert.equal(pasoConError({ ...valores, representanteApellido: "" }, "secreta123", "secreta123"), 3);
});

test("el registro muestra la causa real del error", async () => {
  const { mensajeErrorRegistro } = await import("../routes/auth.js");
  const { RegistrationError } = await import("../src/services/auth-service.js");
  const { ApiError } = await import("../src/services/api-client.js");
  assert.equal(
    mensajeErrorRegistro(new RegistrationError("Ya existe una cuenta con ese correo electrónico.")),
    "Ya existe una cuenta con ese correo electrónico.",
  );
  assert.equal(
    mensajeErrorRegistro(new ApiError("Bad Request", { status: 400, data: { codigo: "X", mensaje: "El CUIT ya está registrado." } })),
    "El CUIT ya está registrado.",
  );
  assert.match(mensajeErrorRegistro(new ApiError("fetch failed", { status: 0 })), /no está disponible/);
  assert.equal(mensajeErrorRegistro(new Error("boom")), "No pudimos registrar la entidad. Intentá nuevamente.");
});
