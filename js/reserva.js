// ============================================================
// reserva.js - Reservas dinámicas desde el catálogo de canchas
// ============================================================

const formularioReserva = document.querySelector("#formReserva");
const listaReserva     = document.querySelector("#listaReservas");
const contador         = document.querySelector("#contadorReservas");
const canchaSelect     = document.querySelector("#canchaSelect");
const costoInput       = document.querySelector("#valorInput");

// Duración fija de 1 hora para cada reserva de cliente
const DURACION_FIJA = 1;

const CLAVE_CANCHA  = "canchasParcheGol";
const CLAVE_RESERVA = "reservas";

// ============================================================
// Validaciones (mismo patrón que admin.js)
// ============================================================

const RANGO_HORARIO = { minimo: "09:00", maximo: "20:00" };

const regex = {
  nombre: /^[\p{L}][\p{L}\s.'’\-]{2,59}$/u,
  telefono: /^3\d{9}$/,
  hora: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
};

// Inputs del formulario
const clienteInput    = document.querySelector("#clienteInput");
const telefonoInput   = document.querySelector("#telefonoInput");
const fechaInput      = document.querySelector("#fechaInput");
const horaInicioInput = document.querySelector("#horaInicioInput");

// Helper: fecha de hoy en formato YYYY-MM-DD (zona local)
function hoyISO() {
  const hoy = new Date();
  const offset = hoy.getTimezoneOffset();
  return new Date(hoy.getTime() - offset * 60000).toISOString().slice(0, 10);
}

// Helper: calcula la fecha máxima permitida sumando 29 días a la fecha local de hoy
// (hoy + 29 días = ventana de 30 días en total) y la devuelve en formato YYYY-MM-DD
function maxFechaReservaISO() {
  const hoy = new Date();
  const offset = hoy.getTimezoneOffset();
  const localHoy = new Date(hoy.getTime() - offset * 60000);
  localHoy.setUTCDate(localHoy.getUTCDate() + 29);
  return localHoy.toISOString().slice(0, 10);
}

// Aplica los atributos min y max al input de fecha para restringir la selección en el calendario
function configurarLimitesFechaReserva() {
  if (!fechaInput) return;
  fechaInput.min = hoyISO();
  fechaInput.max = maxFechaReservaISO();
}

// Convierte una hora en formato "HH:MM" a minutos desde las 00:00
function horaAMinutos(horaStr) {
  const [horas, minutos] = String(horaStr || "").split(":").map(Number);
  if (Number.isNaN(horas) || Number.isNaN(minutos)) return null;
  return horas * 60 + minutos;
}

// Formatea minutos desde las 00:00 como "HH:MM" (por ejemplo 540 -> "09:00", 1260 -> "21:00")
function minutosAHora(totalMinutos) {
  const h = String(Math.floor(totalMinutos / 60)).padStart(2, "0");
  const m = String(totalMinutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

// Genera las opciones del select de horario en franjas de 1 hora ("09:00 - 10:00" hasta "20:00 - 21:00")
// manteniendo como value la hora de inicio ("09:00", "18:00", etc.)
function cargarFranjasHorarias(valorSeleccionado = "18:00") {
  if (!horaInicioInput) return;

  const inicioMin = horaAMinutos(RANGO_HORARIO.minimo);
  const finMin = horaAMinutos(RANGO_HORARIO.maximo);
  if (inicioMin === null || finMin === null) return;

  horaInicioInput.innerHTML = '<option value="" selected disabled>Selecciona un horario</option>';

  for (let actual = inicioMin; actual <= finMin; actual += 60) {
    const horaInicioStr = minutosAHora(actual);
    const horaFinStr = minutosAHora(actual + 60);
    const opcion = document.createElement("option");
    opcion.value = horaInicioStr;
    opcion.textContent = `${horaInicioStr} - ${horaFinStr}`;
    if (horaInicioStr === valorSeleccionado) {
      opcion.selected = true;
    }
    horaInicioInput.appendChild(opcion);
  }
}

// Revisa si ya existe una reserva en la misma fecha cuya hora coincida o se cruce con el nuevo rango
function tieneReservaEnMismaHoraMismoDia(fecha, horaInicio, duracionHoras = DURACION_FIJA) {
  const inicioNuevo = horaAMinutos(horaInicio);
  const durNuevo = Number(duracionHoras) || DURACION_FIJA;
  if (inicioNuevo === null) return false;
  const finNuevo = inicioNuevo + durNuevo * 60;

  return reservas.some((r) => {
    if (r.fecha !== fecha) return false;
    const inicioExistente = horaAMinutos(r.horaInicio);
    const durExistente = Number(r.duracion) || DURACION_FIJA;
    if (inicioExistente === null) return false;
    const finExistente = inicioExistente + durExistente * 60;

    // Impide repetir la misma hora de inicio o solapar franjas en el mismo día
    return r.horaInicio === horaInicio || (inicioNuevo < finExistente && finNuevo > inicioExistente);
  });
}

// Configuración de campos a validar
const camposReserva = [
  {
    el: canchaSelect,
    validar: (v) => Boolean(v) && canchas.some((c) => c.id == v),
  },
  {
    el: clienteInput,
    validar: (v) => regex.nombre.test(v.trim()),
  },
  {
    el: telefonoInput,
    validar: (v) => regex.telefono.test(v.trim()),
  },
  {
    el: fechaInput,
    // Exige que la fecha esté entre hoy y 29 días adelante
    validar: (v) => Boolean(v) && v >= hoyISO() && v <= maxFechaReservaISO(),
  },
  {
    el: horaInicioInput,
    // Valida que se haya elegido una franja de 1 hora dentro del rango permitido
    validar: (v) =>
      regex.hora.test(v) && v >= RANGO_HORARIO.minimo && v <= RANGO_HORARIO.maximo,
  },
];

// Mostrar estado visual (idéntico a admin.js)
function mostrarEstadoCampo(campo, correcto) {
  const contenedor = campo.el.closest(".admin-field");
  campo.el.classList.toggle("is-valid", correcto);
  campo.el.classList.toggle("is-invalid", !correcto);

  if (contenedor) {
    contenedor.querySelector(".valid-feedback")?.classList.toggle("d-block", correcto);
    contenedor.querySelector(".invalid-feedback")?.classList.toggle("d-block", !correcto);
  }
  return correcto;
}

function validarCampo(campo) {
  const correcto = campo.validar(campo.el.value);
  return mostrarEstadoCampo(campo, correcto);
}

// Validación progresiva
camposReserva.forEach((campo) => {
  campo.el.addEventListener("blur", () => validarCampo(campo));
  campo.el.addEventListener("input", () => {
    if (campo.el.classList.contains("is-valid") || campo.el.classList.contains("is-invalid")) {
      validarCampo(campo);
    }
  });
  campo.el.addEventListener("change", () => {
    if (campo.el.classList.contains("is-valid") || campo.el.classList.contains("is-invalid")) {
      validarCampo(campo);
    }
  });
});

// Canchas del catálogo y precio de la cancha actualmente seleccionada
let canchas = JSON.parse(localStorage.getItem(CLAVE_CANCHA) || "[]");
let reservas = JSON.parse(localStorage.getItem(CLAVE_RESERVA) || "[]");
let precioCanchaActual = 0;

// ---------- Utilidades ----------
function formatearPesos(valor) {
  return "$ " + Number(valor).toLocaleString("es-CO");
}

// ---------- Cargar canchas en el select ----------
function cargarCanchasEnSelect() {
  // Limpia todo menos la opción placeholder
  canchaSelect.innerHTML =
    '<option value="" selected disabled>Selecciona una cancha</option>';

  if (canchas.length === 0) {
    const opcion = document.createElement("option");
    opcion.disabled = true;
    opcion.textContent = "No hay canchas registradas";
    canchaSelect.appendChild(opcion);
    canchaSelect.disabled = true;
    return;
  }

  canchaSelect.disabled = false;

  canchas.forEach((cancha) => {
    const opcion = document.createElement("option");
    opcion.value = cancha.id;                 // id real, no índice
    opcion.textContent = `${cancha.titulo} - ${cancha.categoria}`;
    opcion.dataset.precio = cancha.precio;    // precio por hora
    canchaSelect.appendChild(opcion);
  });
}

// ---------- Actualizar costo total ----------
// Como la duración es fija de 1 hora, el costo total equivale al precio de 1 hora de la cancha
function actualizarCostoTotal() {
  const total = precioCanchaActual * DURACION_FIJA;
  costoInput.textContent = formatearPesos(total);
  return total;
}

function limpiarValidacionesReserva() {
  camposReserva.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    const contenedor = el.closest(".admin-field");
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    contenedor?.querySelector(".invalid-feedback")?.classList.remove("d-block");
  });
}

formularioReserva.addEventListener("reset", () => {
  // setTimeout para que corra después del reset nativo
  setTimeout(() => {
    configurarLimitesFechaReserva();
    limpiarValidacionesReserva();
    cargarFranjasHorarias("18:00");
    precioCanchaActual = 0;
    actualizarCostoTotal();
  }, 0);
});

// ---------- Cambio de cancha ----------
canchaSelect.addEventListener("change", function () {
  const opcion = canchaSelect.selectedOptions[0];
  precioCanchaActual = Number(opcion?.dataset.precio) || 0;
  actualizarCostoTotal();

  const campo = camposReserva.find((c) => c.el === canchaSelect);
  if (canchaSelect.classList.contains("is-valid") || canchaSelect.classList.contains("is-invalid")) {
    validarCampo(campo);
  }
});

// ---------- Submit ----------
formularioReserva.addEventListener("submit", function (event) {
  event.preventDefault();

  // Validar todos los campos de una vez
  const todosValidos = camposReserva.map(validarCampo).every(Boolean);

  if (!todosValidos) {
    formularioReserva.querySelector(".is-invalid")?.focus();
    return;
  }

  const duracion   = DURACION_FIJA;

  // Bloquea la creación si ya hay una reserva en la misma hora/franja el mismo día
  if (tieneReservaEnMismaHoraMismoDia(fechaInput.value, horaInicioInput.value, duracion)) {
    Swal.fire({
      icon: "warning",
      title: "Horario no disponible",
      text: "Ya existe una reserva en la misma hora y el mismo día. Solo se permite una hora de juego por día sin repetir horario.",
    });
    return;
  }

  const costoTotal = precioCanchaActual * duracion;
  const canchaObj  = canchas.find((c) => c.id == canchaSelect.value);

  const reserva = {
    id: Date.now(),
    cancha: canchaObj?.titulo ?? "Cancha",
    canchaId: canchaSelect.value,
    nombreUsuario: clienteInput.value.trim(),
    telefono: telefonoInput.value.trim(),
    fecha: fechaInput.value,
    horaInicio: horaInicioInput.value,
    duracion: duracion,
    costo: costoTotal,
  };

  reservas.push(reserva);
  localStorage.setItem(CLAVE_RESERVA, JSON.stringify(reservas));

  mostrarReservas();
  formularioReserva.reset();
  limpiarValidacionesReserva();

  // Restaurar valores por defecto tras reset
  configurarLimitesFechaReserva();
  cargarFranjasHorarias("18:00");
  precioCanchaActual = 0;
  actualizarCostoTotal();

  Swal.fire({
    icon: "success",
    title: "Reserva creada",
    text: `Total: ${formatearPesos(costoTotal)}`,
    timer: 1800,
    showConfirmButton: false,
  });
});

// ---------- Render de reservas ----------
function mostrarReservas() {
  listaReserva.innerHTML = "";

  reservas.forEach(function (reserva) {
    const tarjetaReserva = document.createElement("div");
    tarjetaReserva.className = "tarjeta";

    tarjetaReserva.innerHTML = `
      <p class="cancha">Cancha reservada: ${reserva.cancha}</p>
      <p class="nombresuario">Nombre del usuario: ${reserva.nombreUsuario}</p>
      <p class="telefono">Número de teléfono: ${reserva.telefono}</p>
      <p class="fecha">Fecha de reserva: ${reserva.fecha}</p>
      <p class="horainicio">Hora de inicio del partido: ${reserva.horaInicio}</p>
      <p class="duracion">Duración del partido: ${reserva.duracion} horas</p>
    `;

    const costo = document.createElement("p");
    costo.textContent = "El costo total es: " + formatearPesos(reserva.costo);
    tarjetaReserva.appendChild(costo);

    const botonBorrar = document.createElement("button");
    botonBorrar.className = "botonEliminar";
    botonBorrar.textContent = "Eliminar reserva";
    botonBorrar.addEventListener("click", () => eliminarReserva(reserva.id));
    tarjetaReserva.appendChild(botonBorrar);

    listaReserva.appendChild(tarjetaReserva);
  });

  contador.textContent =
    reservas.length + (reservas.length === 1 ? " reserva" : " reservas");

  // Mostrar u ocultar estado vacío
  const emptyState = document.querySelector("#emptyState");
  if (emptyState) {
    emptyState.classList.toggle("d-none", reservas.length > 0);
  }
}

// ---------- Eliminar ----------
function eliminarReserva(id) {
  reservas = reservas.filter((reserva) => reserva.id !== id);
  localStorage.setItem(CLAVE_RESERVA, JSON.stringify(reservas));
  mostrarReservas();
}

// ---------- Init ----------
function iniciarReservas() {
  // Inicializa min y max de fecha y las franjas horarias de 1 hora al cargar la vista
  configurarLimitesFechaReserva();
  cargarFranjasHorarias("18:00");
  cargarCanchasEnSelect();
  mostrarReservas();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarReservas);
} else {
  iniciarReservas();
}