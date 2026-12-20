// Mapa del seguimiento público: muestra el camión que lleva la donación y lo refresca cada 30 s.
/* global L */

const INTERVALO_MS = 30_000;
const CENTRO_CABA = [-34.6037, -58.3816];
const ZOOM = 14;

const raiz = document.querySelector("[data-seguimiento-mapa]");
if (raiz && window.L) {
  const codigo = raiz.dataset.codigo;
  const actualizado = raiz.querySelector("[data-seguimiento-actualizado]");
  const sinUbicacion = raiz.querySelector("[data-seguimiento-sin-ubicacion]");
  const animar = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const mapa = L.map("seguimiento-mapa", { zoomAnimation: animar, fadeAnimation: animar });
  mapa.setView(CENTRO_CABA, 12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(mapa);
  mapa.attributionControl.setPrefix(false);

  const icono = L.divIcon({
    className: "mapa-marker mapa-marker-ruta",
    html: '<span class="mapa-glifo" aria-hidden="true">▶</span>',
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });
  let marcador = null;
  let temporizador = null;

  async function actualizar() {
    let datos;
    try {
      const respuesta = await fetch(`/seguimiento/ubicacion?codigo=${encodeURIComponent(codigo)}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      datos = await respuesta.json();
    } catch {
      actualizado.textContent = "No se pudo actualizar; se reintenta en 30 segundos.";
      return;
    }

    if (datos.enCamino === false) {
      // La entrega terminó (o volvió al depósito): se recarga para mostrar el estado nuevo.
      clearInterval(temporizador);
      window.location.reload();
      return;
    }
    if (!datos.disponible) {
      sinUbicacion.hidden = false;
      actualizado.textContent = datos.mensaje ?? "Sin ubicación todavía";
      return;
    }

    sinUbicacion.hidden = true;
    const posicion = [datos.latitud, datos.longitud];
    if (!marcador) {
      marcador = L.marker(posicion, { icon: icono, title: `Camión ${datos.patente}` }).addTo(mapa);
      mapa.setView(posicion, ZOOM, { animate: animar });
    } else {
      marcador.setLatLng(posicion);
      if (!mapa.getBounds().contains(posicion)) {
        mapa.panTo(posicion, { animate: animar });
      }
    }
    actualizado.textContent = datos.actualizado && datos.actualizado !== "Sin datos"
      ? `Ubicación informada ${datos.actualizado}`
      : "Ubicación actualizada";
  }

  actualizar();
  temporizador = setInterval(actualizar, INTERVALO_MS);
}
