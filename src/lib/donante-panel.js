// Armado del panel del donante (/donante) a partir de las respuestas de Incentivos.
// Funciones puras: se prueban en test/donante-panel.test.js.
//
// Un donante recién registrado (por ejemplo, con Google) todavía no donó nada: Incentivos recién lo guarda
// con su primera donación. Eso no es un error sino el estado inicial del panel, así que un 404 se muestra
// como sección vacía y los avisos rojos quedan solo para fallas reales (servicio caído, 5xx).

/** El 404 de Incentivos significa "sin actividad todavía" (donante sin donaciones o ranking no publicado). */
export function esVacio(error) {
  return error?.status === 404;
}

/**
 * Como loadSection, pero un 404 devuelve la sección vacía (data null, sin error).
 * El resto de las fallas devuelven { error } con un texto para mostrar.
 */
export async function cargarSeccion(request, normalize = (value) => value) {
  try {
    return { data: normalize(await request()) };
  } catch (error) {
    if (esVacio(error)) return { data: null };
    return { error: error.mensajeUsuario || error.message || "No se pudo cargar la información." };
  }
}

function readArray(value, nombre) {
  if (!Array.isArray(value)) {
    throw new Error(`La respuesta de ${nombre} no tiene el formato esperado.`);
  }
  return value;
}

export const normalizar = Object.freeze({
  misiones: (value) => readArray(value, "misiones"),
  insignias: (value) => readArray(value, "insignias"),
  ranking: (value) => {
    if (!value || !Array.isArray(value.losDestacados)) {
      throw new Error("La respuesta del ranking no tiene el formato esperado.");
    }
    return value;
  },
});

function porcentajeMision(mision) {
  if (!mision.objetivo) return 0;
  return Math.min(100, Math.round((mision.progresoActual / mision.objetivo) * 100));
}

/**
 * Datos de la vista a partir de las cuatro secciones ({ data } o { error }).
 * sinDonaciones: el perfil cargó (o Incentivos todavía no lo conoce) y no hay ninguna donación.
 */
export function armarPanelDonante({ profile, missions, badges, ranking }, username) {
  const perfil = profile.data;
  const donaciones = perfil?.donaciones ?? [];
  const sinDonaciones = !profile.error && donaciones.length === 0;

  const evolucion = perfil?.evolucionDonacionesPorPeriodo ?? [];
  const maxEvolucion = Math.max(1, ...evolucion);
  const cambio = perfil?.comparacionMensual;

  const misiones = (missions.data ?? []).map((mision) => {
    const porcentaje = porcentajeMision(mision);
    return {
      ...mision,
      porcentaje,
      completada: mision.distanciaRestante === 0 || porcentaje >= 100,
    };
  });

  return {
    userName: username,
    sinDonaciones,
    profile: {
      donations: profile.error ? "—" : donaciones.length,
      donationHistory: donaciones,
      points: perfil?.impactoAcumulado ?? (sinDonaciones ? 0 : "—"),
      level: perfil?.categoriaActual ?? "Sin categoría",
      organizations: perfil?.totalOrganizacionesAyudadas ?? (sinDonaciones ? 0 : "—"),
      // Sin donaciones no hay posición ni comparación con el mes anterior: "—" en vez de 0 / 0%.
      position: sinDonaciones ? "—" : perfil?.posicionRanking || "—",
      monthChange: sinDonaciones || cambio == null ? "—" : `${cambio > 0 ? "+" : ""}${Math.round(cambio)}%`,
      // Un donante nuevo no tiene evolución que graficar.
      evolution: sinDonaciones ? [] : evolucion.map((v) => ({ value: v, height: Math.round((v / maxEvolucion) * 100) })),
    },
    missions: misiones,
    // Misiones del nivel inicial, todas en 0: se muestran como "lo que podés lograr".
    misionesPorEmpezar: misiones.length > 0 && misiones.every((mision) => !mision.progresoActual),
    badges: badges.data ?? [],
    ranking: ranking.data?.losDestacados ?? [],
    errors: {
      profile: profile.error,
      missions: missions.error,
      badges: badges.error,
      ranking: ranking.error,
    },
  };
}
