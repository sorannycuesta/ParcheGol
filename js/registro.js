// Si ya hay sesión, no tiene sentido registrarse
Auth.redirigirSiAutenticado();

const form = document.getElementById("formRegistro");


// Expresiones regulares adaptadas a la misma convención del proyecto
const regex = {
  nombre: /^[\p{L}\s.'’\-]{3,50}$/u,
  telefono: /^\d{10}$/,
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  passwordGlobal: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&.#_-])[A-Za-z\d@$!%*?&.#_-]{8,}$/,
};

const reglasRegexPassword = {
  largo: /.{8,}/,
  mayuscula: /[A-Z]/,
  minuscula: /[a-z]/,
  numero: /\d/,
  simbolo: /[@$!%*?&.#_-]/,
};

const elementos = {
  nombre: document.getElementById("nombre"),
  telefono: document.getElementById("telefono"),
  email: document.getElementById("email"),
  password: document.getElementById("password"),
  confirmarPassword: document.getElementById("confirmarPassword"),
  togglePassword: document.getElementById("togglePassword"),
  iconoOjo: document.getElementById("iconoOjo"),
  barraProgreso: document.getElementById("barraProgreso"),
  textoFortaleza: document.getElementById("textoFortaleza"),
  reqLargo: document.getElementById("req-largo"),
  reqMayuscula: document.getElementById("req-mayuscula"),
  reqMinuscula: document.getElementById("req-minuscula"),
  reqNumero: document.getElementById("req-numero"),
  reqSimbolo: document.getElementById("req-simbolo"),
};

// Arreglo de campos siguiendo la misma arquitectura de admin.js
const campos = [
  { el: elementos.nombre, validar: (valor) => regex.nombre.test(valor.trim()) },
  { el: elementos.telefono, validar: (valor) => regex.telefono.test(valor.trim()) },
  { el: elementos.email, validar: (valor) => regex.email.test(valor.trim()) },
  { el: elementos.password, validar: (valor) => regex.passwordGlobal.test(valor) },
  { el: elementos.confirmarPassword, validar: (valor) => valor !== "" && valor === elementos.password.value },
];

// El backend responde con los nombres de sus DTOs; aquí se traducen a los inputs del formulario
const CAMPOS_BACKEND = {
  nombreCompleto: elementos.nombre,
  telefono: elementos.telefono,
  correo: elementos.email,
  contrasena: elementos.password,
};

function mostrarEstadoCampo(campo, correcto) {
  const contenedor = campo.el.closest(".mb-3, .mb-4, .admin-field");
  campo.el.classList.toggle("is-valid", correcto);
  campo.el.classList.toggle("is-invalid", !correcto);

  if (contenedor) {
    contenedor.querySelector(".valid-feedback")?.classList.toggle("d-block", correcto);
    const feedback = contenedor.querySelector(".invalid-feedback");
    feedback?.classList.toggle("d-block", !correcto);
    if (correcto) restaurarTextoFeedback(feedback);
  }
  return correcto;
}

// Guarda y restaura el texto original de los mensajes, para no perderlo al mostrar
// los errores que devuelve el backend.
function restaurarTextoFeedback(feedback) {
  if (feedback?.dataset.textoOriginal !== undefined) {
    feedback.textContent = feedback.dataset.textoOriginal;
    delete feedback.dataset.textoOriginal;
  }
}

function restaurarMensajesCampos() {
  form.querySelectorAll(".invalid-feedback").forEach(restaurarTextoFeedback);
}

// Pinta un error por campo y lo asocia al input correspondiente
function marcarErrorBackend(input, mensaje) {
  const contenedor = input.closest(".mb-3, .mb-4, .admin-field");
  if (!contenedor) return;
  input.classList.remove("is-valid");
  input.classList.add("is-invalid");

  const feedback = contenedor.querySelector(".invalid-feedback");
  if (feedback) {
    if (feedback.dataset.textoOriginal === undefined) {
      feedback.dataset.textoOriginal = feedback.textContent;
    }
    feedback.textContent = mensaje;
    feedback.classList.add("d-block");
  }
}

// Devuelve true si al menos un error del backend quedó asociado a un campo
function aplicarErroresBackend(campos) {
  const entradas = Object.entries(campos || {});
  if (entradas.length === 0) return false;

  let primero = null;
  entradas.forEach(([nombre, mensaje]) => {
    const input = CAMPOS_BACKEND[nombre];
    if (!input) return;
    marcarErrorBackend(input, mensaje);
    if (!primero) primero = input;
  });

  primero?.focus();
  return Boolean(primero);
}

function avisarError(mensaje) {
  if (typeof Swal !== "undefined") {
    Swal.fire({ icon: "error", title: "No se pudo crear la cuenta", text: mensaje });
  } else {
    alert(mensaje);
  }
}

function validarCampo(campo) {
  const correcto = campo.validar(campo.el.value);
  return mostrarEstadoCampo(campo, correcto);
}

// Validación progresiva idéntica a admin.js (blur e input)
campos.forEach((campo) => {
  campo.el.addEventListener("blur", () => validarCampo(campo));
  campo.el.addEventListener("input", () => {
    if (campo.el.classList.contains("is-valid") || campo.el.classList.contains("is-invalid")) {
      validarCampo(campo);
    }
  });
});

// Lógica visual de la barra de progreso y requisitos de la contraseña
function actualizarProgresoPassword(valor) {
  const evaluaciones = [
    { cumple: reglasRegexPassword.largo.test(valor), el: elementos.reqLargo },
    { cumple: reglasRegexPassword.mayuscula.test(valor), el: elementos.reqMayuscula },
    { cumple: reglasRegexPassword.minuscula.test(valor), el: elementos.reqMinuscula },
    { cumple: reglasRegexPassword.numero.test(valor), el: elementos.reqNumero },
    { cumple: reglasRegexPassword.simbolo.test(valor), el: elementos.reqSimbolo },
  ];

  let cumplidos = 0;

  evaluaciones.forEach(({ cumple, el }) => {
    if (!el) return;
    const icono = el.querySelector("i");
    el.classList.toggle("cumplido", cumple);

    if (cumple) {
      cumplidos++;
      if (icono) icono.className = "bi bi-check-circle-fill";
    } else {
      if (icono) icono.className = "bi bi-circle";
    }
  });

  const porcentaje = (cumplidos / evaluaciones.length) * 100;
  if (elementos.barraProgreso) {
    elementos.barraProgreso.style.width = `${porcentaje}%`;
    elementos.barraProgreso.className = "progress-bar";
  }

  if (elementos.textoFortaleza) {
    if (valor.length === 0) {
      elementos.textoFortaleza.textContent = "Sin definir";
      elementos.textoFortaleza.className = "strength-badge badge-neutral";
    } else if (porcentaje <= 40) {
      elementos.barraProgreso.classList.add("bg-danger");
      elementos.textoFortaleza.textContent = "Débil";
      elementos.textoFortaleza.className = "strength-badge badge-weak";
    } else if (porcentaje < 100) {
      elementos.barraProgreso.classList.add("bg-warning");
      elementos.textoFortaleza.textContent = "Media";
      elementos.textoFortaleza.className = "strength-badge badge-medium";
    } else {
      elementos.barraProgreso.classList.add("bg-success");
      elementos.textoFortaleza.textContent = "Fuerte";
      elementos.textoFortaleza.className = "strength-badge badge-strong";
    }
  }
}

// Mostrar / Ocultar contraseña con el botón del ojo
if (elementos.togglePassword) {
  elementos.togglePassword.addEventListener("click", () => {
    const esOculta = elementos.password.type === "password";
    elementos.password.type = esOculta ? "text" : "password";
    elementos.togglePassword.title = esOculta ? "Ocultar contraseña" : "Mostrar contraseña";

    if (elementos.iconoOjo) {
      elementos.iconoOjo.classList.toggle("bi-eye", !esOculta);
      elementos.iconoOjo.classList.toggle("bi-eye-slash", esOculta);
    }
  });
}

// Evento input específico para la barra de progreso de la contraseña
elementos.password.addEventListener("input", (e) => {
  actualizarProgresoPassword(e.target.value);

  // Sincronizar revalidación de confirmar contraseña si ya fue tocada
  if (elementos.confirmarPassword.value !== "" && 
     (elementos.confirmarPassword.classList.contains("is-valid") || elementos.confirmarPassword.classList.contains("is-invalid"))) {
    validarCampo(campos.find(c => c.el === elementos.confirmarPassword));
  }
});

function limpiarValidaciones() {
  restaurarMensajesCampos();
  campos.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    const contenedor = el.closest(".mb-3, .mb-4, .admin-field");
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    contenedor?.querySelector(".invalid-feedback")?.classList.remove("d-block");
  });
  actualizarProgresoPassword("");
}

// Captura los datos con la forma que espera POST /api/auth/registro
function capturarDatosUsuario() {
  return {
    nombreCompleto: elementos.nombre.value.trim(),
    telefono: elementos.telefono.value.trim(),
    correo: elementos.email.value.trim(),
    contrasena: elementos.password.value,
  };
}

// Envío: crea la cuenta en el backend y luego inicia sesión automáticamente
form.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  const todosValidos = campos.map(validarCampo).every(Boolean);

  if (!todosValidos) {
    form.querySelector(".is-invalid")?.focus();
    return;
  }

  const datos = capturarDatosUsuario();
  const boton = form.querySelector('button[type="submit"]');
  const contenidoOriginal = boton.innerHTML;

  boton.disabled = true;
  boton.innerHTML =
    '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Creando cuenta...';

  try {
    restaurarMensajesCampos();

    const registro = await Auth.registrarUsuario(datos);
    if (!registro.ok) {
      // Si el backend señaló campos concretos, se pintan; si no, se avisa en general
      if (!aplicarErroresBackend(registro.campos)) avisarError(registro.error);
      return;
    }

    const login = await Auth.iniciarSesion(datos.correo, datos.contrasena);
    if (!login.ok) {
      avisarError(
        `La cuenta se creó, pero no se pudo iniciar sesión: ${login.error}`
      );
      return;
    }

    form.reset();
    limpiarValidaciones();

    if (elementos.password) elementos.password.type = "password";
    if (elementos.iconoOjo) elementos.iconoOjo.classList.replace("bi-eye-slash", "bi-eye");

    if (typeof Swal !== "undefined") {
      Swal.fire({
        icon: "success",
        title: "¡Cuenta creada con éxito!",
        text: "Ya estás dentro de ParcheGol.",
        timer: 2000,
        timerProgressBar: true,
        showConfirmButton: false,
      }).then(() => (window.location.href = "index.html"));
    } else {
      window.location.href = "index.html";
    }
  } finally {
    boton.disabled = false;
    boton.innerHTML = contenidoOriginal;
  }
});

form.addEventListener("reset", () => {
  window.setTimeout(limpiarValidaciones, 0);
});