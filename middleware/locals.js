import { ROLE_ALIASES, userHasRole } from "./auth.js";
import { AUTH_DEV_BYPASS } from "../src/config.js";

/**
 * Navegación principal. Cada ítem lista los roles que lo ven (la ruta además está protegida en
 * el servidor). Sin sesión no hay pestañas: la landing ya tiene los accesos a seguimiento,
 * registro e ingreso. Así una persona donante no ve las pestañas de entidad ni de administración.
 */
const NAVIGATION = [
  { path: "/seguimiento", label: "Seguimiento", roles: ["DONANTE", "ENTIDAD"] },
  { path: "/donante", label: "Donante", roles: ["DONANTE"] },
  { path: "/donante/donaciones", label: "Mis donaciones", roles: ["DONANTE"] },
  { path: "/entidad", label: "Entidad", roles: ["ENTIDAD"] },
  { path: "/entidad/donaciones", label: "Donaciones asignadas", roles: ["ENTIDAD"] },
  { path: "/administracion", label: "Panel", roles: ["ADMIN"] },
  { path: "/admin/donaciones/pendientes", activePrefix: "/admin/donaciones", label: "Donaciones", roles: ["ADMIN"] },
  { path: "/admin/logistica/camiones", activePrefix: "/admin/logistica", label: "Logística", roles: ["ADMIN"] },
  { path: "/admin/categorias", label: "Categorías", roles: ["ADMIN"] },
  { path: "/admin/rankings", label: "Rankings", roles: ["ADMIN"] },
];

function userLabel(user) {
  return user?.nombre ?? user?.username ?? user?.email ?? "Sesión iniciada";
}

function isActive(itemPath, requestPath) {
  if (!itemPath) {
    return false;
  }
  if (itemPath === "/") {
    return requestPath === "/";
  }
  return requestPath === itemPath || requestPath.startsWith(`${itemPath}/`);
}

function canSee(item, user, bypass) {
  return bypass || item.roles.some((role) => userHasRole(user, ROLE_ALIASES[role]));
}

const prefixOf = (item) => (item.activePrefix === undefined ? item.path : item.activePrefix);

/**
 * Links del menú según la sesión y la ruta actual. Pura, para poder testearla.
 * Si varias pestañas coinciden (por ejemplo "/entidad" y "/entidad/donaciones"), se marca solo la más específica.
 */
export function navigationFor(user, requestPath, { bypass = AUTH_DEV_BYPASS } = {}) {
  const visibles = NAVIGATION.filter((item) => canSee(item, user, bypass));
  const activa = visibles
    .filter((item) => isActive(prefixOf(item), requestPath))
    .reduce((mejor, item) => (!mejor || prefixOf(item).length > prefixOf(mejor).length ? item : mejor), null);
  return visibles.map((item) => ({
    path: item.path,
    label: item.label,
    href: item.path,
    active: item === activa,
  }));
}

/** Datos comunes del layout: usuario de la sesión y navegación principal. */
export function layoutLocals(req, res, next) {
  const user = req.session?.user ?? null;
  res.locals.user = user;
  res.locals.userLabel = userLabel(user);
  res.locals.links = navigationFor(user, req.path);
  next();
}
