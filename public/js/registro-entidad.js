import { validarCampos } from './validacion.js';

const form = document.querySelector('#entity-register-form');
if (form) {
  const panels = [...form.querySelectorAll('[data-register-step]')];
  const labels = [...document.querySelectorAll('[data-step-label]')];
  const previous = form.querySelector('[data-register-prev]');
  const next = form.querySelector('[data-register-next]');
  const submit = form.querySelector('[data-register-submit]');
  const password = form.querySelector('[name="password"]');
  const passwordConfirmation = form.querySelector('[name="passwordConfirmation"]');
  let current = 1;

  // "Repetir contraseña" se valida en el paso 2, no recién al enviar el formulario.
  function checkPasswords() {
    const mismatch = passwordConfirmation.value !== '' && passwordConfirmation.value !== password.value;
    passwordConfirmation.setCustomValidity(mismatch ? 'Las contraseñas no coinciden.' : '');
  }
  password.addEventListener('input', checkPasswords);
  passwordConfirmation.addEventListener('input', checkPasswords);

  function showStep(step) {
    current = step;
    panels.forEach((panel) => { panel.hidden = Number(panel.dataset.registerStep) !== step; });
    labels.forEach((label) => {
      const number = Number(label.dataset.stepLabel);
      label.classList.toggle('is-current', number === step);
      label.classList.toggle('is-complete', number < step);
      if (number === step) label.setAttribute('aria-current', 'step');
      else label.removeAttribute('aria-current');
    });
    previous.hidden = step === 1;
    next.hidden = step === panels.length;
    submit.hidden = step !== panels.length;
    if (step === panels.length) fillSummary();
  }

  // Mismo formato de error que el resto del sitio: campo en rojo y aviso arriba (public/js/validacion.js).
  function validateStep(step) {
    if (step === 2) checkPasswords();
    const panel = panels[step - 1];
    if (validarCampos(panel, { form, incluirOcultos: true })) return true;
    showStep(step);
    form.querySelector('.resumen-errores')?.focus();
    return false;
  }

  function fillSummary() {
    const data = new FormData(form);
    const types = { COMEDOR: 'Comedor', ESCUELARURAL: 'Escuela rural', ESPACIOTUTORIA: 'Espacio de tutoría' };
    const values = {
      razonSocial: data.get('razonSocial'),
      tipoEntidad: types[data.get('tipoEntidad')] || '',
      cuit: data.get('cuit'),
      direccion: data.get('direccion'),
      email: data.get('email'),
      representante: `${data.get('representanteNombre')} ${data.get('representanteApellido')}`.trim(),
    };
    for (const [key, value] of Object.entries(values)) {
      document.querySelector(`[data-summary="${key}"]`).textContent = value;
    }
  }

  previous.addEventListener('click', () => showStep(current - 1));
  next.addEventListener('click', () => { if (validateStep(current)) showStep(current + 1); });
  form.addEventListener('submit', (event) => {
    for (let step = 1; step < panels.length; step += 1) {
      if (!validateStep(step)) { event.preventDefault(); return; }
    }
  });
  // Si el servidor rechazó el registro, se vuelve al paso donde está el problema.
  const initialStep = Number(form.dataset.initialStep);
  showStep(initialStep >= 1 && initialStep <= panels.length ? initialStep : 1);
}
