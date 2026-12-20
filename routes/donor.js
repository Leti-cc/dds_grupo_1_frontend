import { Router } from "express";
import { ROLE_ALIASES, userHasRole } from "../middleware/auth.js";
import { armarPanelDonante, cargarSeccion, normalizar } from "../src/lib/donante-panel.js";
import { authService } from "../src/services/auth-service.js";
import { donatrackService } from "../src/services/donatrack-service.js";

const router = Router();

async function loadDonorPage(req) {
  const session = authService.getSession(req);
  const user = session?.user;
  // Incentivos identifica al donante por su id en Donaciones (se guarda en la sesión en el callback
  // de login), igual que Donaciones al registrar cada donación (DestinatarioResolver.identificadorDe).
  const donanteId = user?.donanteId != null ? String(user.donanteId) : null;
  if (!user || !userHasRole(user, ROLE_ALIASES.DONANTE)) {
    return {
      userName: "",
      authMessage: user
        ? "Tu cuenta no tiene el perfil de donante."
        : "Iniciá sesión como donante para consultar el perfil.",
      profile: {
        donations: "—",
        donationHistory: [],
        points: "—",
        level: "Ingresá para consultar",
      },
    };
  }
  if (!donanteId) {
    return {
      userName: "",
      authMessage: "Tu cuenta todavía no está asociada a un donante con donaciones registradas en DonaTrack.",
      profile: {
        donations: "—",
        donationHistory: [],
        points: "—",
        level: "Sin datos de perfil",
      },
    };
  }

  // Un 404 de Incentivos = donante sin actividad todavía (ver src/lib/donante-panel.js): sección vacía, no error.
  const [profile, missions, badges, ranking] = await Promise.all([
    cargarSeccion(() => donatrackService.getDonorProfile(req, donanteId)),
    cargarSeccion(() => donatrackService.getDonorMissions(req, donanteId), normalizar.misiones),
    cargarSeccion(() => donatrackService.getDonorBadges(req, donanteId), normalizar.insignias),
    cargarSeccion(() => donatrackService.getDonorRanking(req), normalizar.ranking),
  ]);
  return armarPanelDonante({ profile, missions, badges, ranking }, user.nombre ?? user.username ?? "");
}

router.get("/donante", async (req, res) => {
  res.render("donor", { title: "Donante", ...(await loadDonorPage(req)) });
});

export default router;
