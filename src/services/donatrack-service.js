import { apiRequest } from "./api-client.js";
import * as logistica from "./logistica-client.js";

export const donatrackService = {
  getDonations: (req, params = {}) =>
    apiRequest(req, "donaciones", `/api/donaciones${toQueryString(params)}`),
  getEntities: (req) =>
    apiRequest(req, "donaciones", "/api/entidades-beneficiarias"),
  createEntity: (req, entity) =>
    apiRequest(req, "donaciones", "/api/entidades-beneficiarias", {
      method: "POST",
      body: entity,
    }),
  getEntityByIdentity: (req, keycloakUserId) =>
    apiRequest(req, "donaciones", `/api/entidades-beneficiarias/por-identidad/${encodeURIComponent(keycloakUserId)}`),
  getDonorByIdentity: (req, keycloakUserId) =>
    apiRequest(req, "donaciones", `/api/donantes/por-identidad/${encodeURIComponent(keycloakUserId)}`),
  /** Alta del propio donante tras el primer ingreso con Google. El backend toma sub y email del token. */
  registerOwnDonor: (req, donor) =>
    apiRequest(req, "donaciones", "/api/donantes/por-identidad", {
      method: "POST",
      body: donor,
    }),
  getNeeds: (req, params = {}) =>
    apiRequest(req, "donaciones", `/api/necesidades${toQueryString(params)}`),
  /** Baja de una necesidad propia que todavía no se satisfizo (409 si ya se satisfizo). */
  deleteNeed: (req, id) =>
    apiRequest(req, "donaciones", `/api/necesidades/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getSubcategories: (req) => apiRequest(req, "donaciones", "/api/subcategorias"),
  createNeed: (req, need) =>
    apiRequest(req, "donaciones", "/api/necesidades", {
      method: "POST",
      body: need,
    }),
  getDonors: (req) => apiRequest(req, "donaciones", "/api/donantes"),
  getDeliveries: (req, params = {}) =>
    logistica.listarEntregas(req, params.estado),
  getDelivery: (req, id) =>
    logistica.obtenerEntrega(req, id),
  getTrucks: (req) =>
    logistica.listarCamiones(req),
  /** Historial paginado: devuelve { contenido, pagina, tamanio, totalElementos, totalPaginas }. page empieza en 0. */
  getNotifications: (req, { page = 0, size = 10 } = {}) =>
    apiRequest(req, "notificaciones", `/api/notificaciones${toQueryString({ page, size })}`),
  getDonorProfile: (req, donanteId) =>
    apiRequest(
      req,
      "incentivos",
      `/api/incentivos/donantes/${encodeURIComponent(donanteId)}/perfil-analitico`,
    ),
  getDonorMissions: (req, donanteId) =>
    apiRequest(
      req,
      "incentivos",
      `/api/incentivos/donantes/${encodeURIComponent(donanteId)}/misiones-progreso`,
    ),
  getDonorBadges: (req, donanteId) =>
    apiRequest(
      req,
      "incentivos",
      `/api/incentivos/donantes/${encodeURIComponent(donanteId)}/vitrina`,
    ),
  getRankingPeriods: (req) =>
    apiRequest(req, "incentivos", "/api/incentivos/rankings"),
  getDonorRanking: (req, period = "ultimo") =>
    apiRequest(req, "incentivos", `/api/incentivos/rankings/${encodeURIComponent(period)}/destacados`),
};

function toQueryString(params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}
