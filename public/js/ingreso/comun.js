// JS del navegador para todo el flujo 3: solo interacción. Los datos llegan renderizados por el servidor.
//  - Foco en el resumen de errores cuando el formulario vuelve con errores (WCAG).
//  - Estado de carga de la búsqueda de donantes (el backend recorre todos los donantes en memoria).

const resumenErrores = document.querySelector("#resumen-errores");
if (resumenErrores) {
  resumenErrores.focus();
}

// Skeleton de los resultados mientras llega la búsqueda (más de 300 ms se nota).
document.addEventListener("submit", (evento) => {
  const formulario = evento.target.closest?.("form[data-busqueda]");
  if (!formulario || evento.defaultPrevented) {
    return;
  }
  const resultados = document.querySelector("[data-resultados]");
  const destino = resultados ?? document.createElement("section");
  if (!resultados) {
    destino.className = "surface-card section-block";
    formulario.closest(".section-block")?.after(destino);
  }
  destino.setAttribute("aria-busy", "true");
  destino.innerHTML =
    '<p class="visually-hidden">Buscando donantes…</p><div aria-hidden="true">' +
    '<div class="skeleton sk-fila"></div><div class="skeleton sk-fila"></div><div class="skeleton sk-fila"></div></div>';
});

// Al volver con "atrás" (bfcache) no puede quedar el skeleton.
window.addEventListener("pageshow", (evento) => {
  if (evento.persisted && document.querySelector("[data-resultados][aria-busy]")) {
    window.location.reload();
  }
});
