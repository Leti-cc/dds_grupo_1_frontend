// Patente en mayúsculas mientras se escribe.

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-mayusculas]")) {
    event.target.value = event.target.value.toUpperCase();
  }
});
