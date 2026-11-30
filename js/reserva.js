// ============================================================
// reserva.js - Reservas dinámicas desde el catálogo de canchas
// ============================================================

const formularioReserva = document.querySelector("#formReserva");
const listaReserva     = document.querySelector("#listaReservas");
const contador         = document.querySelector("#contadorReservas");
const canchaSelect     = document.querySelector("#canchaSelect");
const duracionInput    = document.querySelector("#duracionInput");
const costoInput       = document.querySelector("#valorInput");
// Luisa: Referencia al cuadro de información de la cancha en el formulario
const infoCanchaForm   = document.querySelector("#infoCanchaForm");

const CLAVE_CANCHA       = "canchasParcheGol";
const CLAVE_RESERVA      = "reservas";
// Luisa: Clave compartida con catalogo.js para recibir la cancha preseleccionada y datos de reserva rápida
const CLAVE_PRESELECCION = "preseleccionReservaParcheGol";

// Luisa: Diccionario para convertir claves booleanas de servicios en etiquetas legibles
const SERVICIOS_LABEL = {
  hidratacion: "Hidratación",
  petos: "Petos incluidos",
  balones: "Balones",
};

const RANGO_HORARIO = { minimo: "09:00", maximo: "20:00" };

const regex = {
  nombre: /^[\p{L}][\p{L}\s.'’\-]{2,59}$/u,
  telefono: /^3\d{9}$/,
  hora: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
  duracion: /^[1-3]$/,
};

const clienteInput    = document.querySelector("#clienteInput");
const telefonoInput   = document.querySelector("#telefonoInput");
const fechaInput      = document.querySelector("#fechaInput");
const horaInicioInput = document.querySelector("#horaInicioInput");

function hoyISO() {
  const hoy = new Date();
  const offset = hoy.getTimezoneOffset();
  return new Date(hoy.getTime() - offset * 60000).toISOString().slice(0, 10);
}

const camposReserva = [
  { el: canchaSelect, validar: (v) => Boolean(v) && canchas.some((c) => c.id == v) },
  { el: clienteInput, validar: (v) => regex.nombre.test(v.trim()) },
  { el: telefonoInput, validar: (v) => regex.telefono.test(v.trim()) },
  { el: fechaInput, validar: (v) => Boolean(v) && v >= hoyISO() },
  { el: horaInicioInput, validar: (v) => regex.hora.test(v) && v >= RANGO_HORARIO.minimo && v <= RANGO_HORARIO.maximo },
  { el: duracionInput, validar: (v) => regex.duracion.test(String(v).trim()) },
];

function mostrarEstadoCampo(campo, correcto) {
  // Luisa: Se amplían los selectores de contenedor para soportar .mb-3 y .col-6 además de .admin-field
  const contenedor = campo.el.closest(".admin-field, .mb-3, .col-6");
  campo.el.classList.toggle("is-valid", correcto);
  campo.el.classList.toggle("is-invalid", !correcto);
  if (contenedor) {
    contenedor.querySelector(".valid-feedback")?.classList.toggle("d-block", correcto);
    contenedor.querySelector(".invalid-feedback")?.classList.toggle("d-block", !correcto);
  }
  return correcto;
}

function validarCampo(campo) {
  return mostrarEstadoCampo(campo, campo.validar(campo.el.value));
}

camposReserva.forEach((campo) => {
  campo.el.addEventListener("blur", () => validarCampo(campo));
  campo.el.addEventListener("input", () => {
    if (campo.el.classList.contains("is-valid") || campo.el.classList.contains("is-invalid")) validarCampo(campo);
  });
  campo.el.addEventListener("change", () => {
    if (campo.el.classList.contains("is-valid") || campo.el.classList.contains("is-invalid")) validarCampo(campo);
  });
});

let canchas = JSON.parse(localStorage.getItem(CLAVE_CANCHA) || "[]");
let reservas = JSON.parse(localStorage.getItem(CLAVE_RESERVA) || "[]");
let precioCanchaActual = 0;
// Luisa: Guarda los datos recibidos en la preselección y el id de la reserva en edición
let preseleccionActual = null;
let editandoId = null;

function formatearPesos(valor) {
  return "$ " + Number(valor).toLocaleString("es-CO");
}

// Luisa: Formatea servicios (string, array u objeto booleano) como texto separado por puntos
function formatearServicios(servicios) {
  if (!servicios) return "";
  if (typeof servicios === "string") return servicios;
  if (Array.isArray(servicios)) return servicios.join(" · ");
  return Object.entries(servicios)
    .filter(([, ok]) => Boolean(ok))
    .map(([k]) => SERVICIOS_LABEL[k] || k)
    .join(" · ");
}

// Luisa: Obtiene el horario desde disponibilidad, horario directo o datos adicionales
function obtenerHorario(c, extra = {}) {
  if (c?.disponibilidad?.horaInicio && c?.disponibilidad?.horaFin) {
    return `${c.disponibilidad.horaInicio} - ${c.disponibilidad.horaFin}`;
  }
  return c?.horario || extra.canchaHorario || "";
}

// Luisa: Muestra descripción, horario y servicios en el formulario (sin foto)
function mostrarInfoCancha(c, extra = {}) {
  if (!infoCanchaForm) return;
  const horario = obtenerHorario(c, extra);
  const servicios = formatearServicios(c?.servicios ?? extra.canchaServicios);
  const desc = c?.descripcion || extra.canchaDescripcion || "";
  const partes = [desc, horario ? `Horario: ${horario}` : "", servicios ? `Incluye: ${servicios}` : ""].filter(Boolean);
  infoCanchaForm.textContent = partes.join(" · ");
  infoCanchaForm.classList.toggle("d-none", partes.length === 0);
}

function cargarCanchasEnSelect() {
  canchaSelect.innerHTML = '<option value="" selected disabled>Selecciona una cancha</option>';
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
    opcion.value = cancha.id;
    opcion.textContent = `${cancha.titulo} - ${cancha.categoria}`;
    opcion.dataset.precio = cancha.precio;
    canchaSelect.appendChild(opcion);
  });
}

// Luisa: Aplica la cancha, fecha y hora enviadas desde el catálogo o desde Reserva rápida
function aplicarPreseleccion() {
  const params = new URLSearchParams(window.location.search);
  const raw = localStorage.getItem(CLAVE_PRESELECCION);
  let d = null;
  if (raw) { try { d = JSON.parse(raw); } catch { d = null; } }
  preseleccionActual = d;

  const canchaId = d?.canchaId ?? params.get("cancha") ?? "";
  const encontrada = canchas.find((c) => String(c.id) === String(canchaId));
  if (encontrada) {
    canchaSelect.value = encontrada.id;
    precioCanchaActual = Number(encontrada.precio) || 0;
  } else if (d?.canchaPrecio) {
    precioCanchaActual = Number(d.canchaPrecio) || 0;
  }

  mostrarInfoCancha(encontrada, d || {});

  const fecha = d?.fecha || params.get("fecha") || "";
  const hora = d?.horaInicio || params.get("hora") || "";
  if (fecha) fechaInput.value = fecha;
  if (hora) horaInicioInput.value = hora;

  // Luisa: Limpia la preselección temporal tras aplicarla
  if (raw) localStorage.removeItem(CLAVE_PRESELECCION);
  actualizarCostoTotal();
}

function actualizarCostoTotal() {
  const duracion = Number(duracionInput.value) || 0;
  const total = precioCanchaActual * duracion;
  costoInput.textContent = formatearPesos(total);
  return total;
}

function limpiarValidacionesReserva() {
  camposReserva.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    // Luisa: Coincide con los contenedores usados en mostrarEstadoCampo
    const contenedor = el.closest(".admin-field, .mb-3, .col-6");
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    contenedor?.querySelector(".invalid-feedback")?.classList.remove("d-block");
  });
}

// Luisa: Reinicia estado de edición/preselección y limpia la información de la cancha en el form
function resetearEstadoForm() {
  editandoId = null;
  preseleccionActual = null;
  duracionInput.value = 2;
  horaInicioInput.value = "18:00";
  precioCanchaActual = 0;
  mostrarInfoCancha(null);
  actualizarCostoTotal();
}

formularioReserva.addEventListener("reset", () => {
  setTimeout(() => {
    limpiarValidacionesReserva();
    // Luisa: Delega el reinicio completo a resetearEstadoForm()
    resetearEstadoForm();
  }, 0);
});

// ---------- Cambio de cancha ----------
canchaSelect.addEventListener("change", function () {
  const opcion = canchaSelect.selectedOptions[0];
  // Luisa: Busca el objeto de cancha para tomar su precio y mostrar su información en el form
  const canchaObj = canchas.find((c) => c.id == canchaSelect.value);
  precioCanchaActual = Number(canchaObj?.precio ?? opcion?.dataset.precio) || 0;
  mostrarInfoCancha(canchaObj);
  actualizarCostoTotal();
  const campo = camposReserva.find((c) => c.el === canchaSelect);
  if (canchaSelect.classList.contains("is-valid") || canchaSelect.classList.contains("is-invalid")) {
    validarCampo(campo);
  }
});

// ---------- Cambio de duración ----------
duracionInput.addEventListener("input", actualizarCostoTotal);

// Luisa: Carga una reserva confirmada en el formulario para editarla
function editarReserva(id) {
  const r = reservas.find((item) => item.id === id);
  if (!r) return;
  editandoId = r.id;
  limpiarValidacionesReserva();

  const canchaObj = canchas.find((c) => String(c.id) === String(r.canchaId));
  if (canchaObj) {
    canchaSelect.value = canchaObj.id;
    precioCanchaActual = Number(canchaObj.precio) || 0;
  } else {
    canchaSelect.value = "";
    precioCanchaActual = Number(r.costo) / (Number(r.duracion) || 1) || 0;
  }

  mostrarInfoCancha(canchaObj, r);
  clienteInput.value = r.nombreUsuario;
  telefonoInput.value = r.telefono;
  fechaInput.value = r.fecha;
  horaInicioInput.value = r.horaInicio;
  duracionInput.value = r.duracion;
  actualizarCostoTotal();
  formularioReserva.scrollIntoView({ behavior: "smooth" });
}

// ---------- Submit ----------
formularioReserva.addEventListener("submit", function (event) {
  event.preventDefault();
  if (!camposReserva.map(validarCampo).every(Boolean)) {
    formularioReserva.querySelector(".is-invalid")?.focus();
    return;
  }

  const duracion = Number(duracionInput.value);
  const costoTotal = precioCanchaActual * duracion;
  const canchaObj = canchas.find((c) => c.id == canchaSelect.value);

  // Luisa: Incluye categoría, horario, servicios e imagen de la cancha dentro de los datos de la reserva
  const datos = {
    cancha: canchaObj?.titulo ?? preseleccionActual?.canchaTitulo ?? "Cancha",
    canchaId: canchaSelect.value,
    canchaCategoria: canchaObj?.categoria ?? preseleccionActual?.canchaCategoria ?? "",
    canchaHorario: obtenerHorario(canchaObj, preseleccionActual || {}),
    canchaServicios: formatearServicios(canchaObj?.servicios ?? preseleccionActual?.canchaServicios),
    canchaImagen: canchaObj?.imagen || preseleccionActual?.canchaImagen || "",
    nombreUsuario: clienteInput.value.trim(),
    telefono: telefonoInput.value.trim(),
    fecha: fechaInput.value,
    horaInicio: horaInicioInput.value,
    duracion,
    costo: costoTotal,
  };

  // Luisa: Si editandoId está activo, actualiza la reserva existente; si no, crea una nueva
  if (editandoId !== null) {
    reservas = reservas.map((r) => (r.id === editandoId ? { ...r, ...datos } : r));
  } else {
    reservas.push({ id: Date.now(), ...datos });
  }

  localStorage.setItem(CLAVE_RESERVA, JSON.stringify(reservas));
  mostrarReservas();
  formularioReserva.reset();
  limpiarValidacionesReserva();
  // Luisa: Restaura valores por defecto y limpia el estado de edición/preselección
  resetearEstadoForm();

  Swal.fire({
    icon: "success",
    // Luisa: Ajusta el título del alert según se haya actualizado o creado la reserva
    title: editandoId !== null ? "Reserva actualizada" : "Reserva creada",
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

    // Luisa: Recupera foto, servicios y horario desde la reserva o desde la cancha en catálogo
    const canchaObj = canchas.find((c) => String(c.id) === String(reserva.canchaId));
    const foto = reserva.canchaImagen || canchaObj?.imagen || "";
    const servicios = reserva.canchaServicios || formatearServicios(canchaObj?.servicios);
    const horario = reserva.canchaHorario || obtenerHorario(canchaObj);

    // Luisa: Muestra la foto de la cancha al confirmar la reserva, junto con horario y servicios
    tarjetaReserva.innerHTML = `
      ${foto ? `<img src="${foto}" alt="Foto de ${reserva.cancha}" class="reserva-cancha-img">` : ""}
      <p class="cancha">Cancha reservada: ${reserva.cancha}${reserva.canchaCategoria ? ` (${reserva.canchaCategoria})` : ""}</p>
      ${horario ? `<p class="horario-cancha">Horario: ${horario}</p>` : ""}
      ${servicios ? `<p class="servicios-cancha">Incluye: ${servicios}</p>` : ""}
      <p class="nombresuario">Nombre del usuario: ${reserva.nombreUsuario}</p>
      <p class="telefono">Número de teléfono: ${reserva.telefono}</p>
      <p class="fecha">Fecha de reserva: ${reserva.fecha}</p>
      <p class="horainicio">Hora de inicio del partido: ${reserva.horaInicio}</p>
      <p class="duracion">Duración del partido: ${reserva.duracion} horas</p>
    `;

    const costo = document.createElement("p");
    costo.textContent = "El costo total es: " + formatearPesos(reserva.costo);
    tarjetaReserva.appendChild(costo);

    // Luisa: Contenedor para agrupar los botones de editar y eliminar
    const acciones = document.createElement("div");
    acciones.className = "acciones-reserva";

    // Luisa: Botón para editar una reserva confirmada
    const botonEditar = document.createElement("button");
    botonEditar.type = "button";
    botonEditar.className = "botonEditar";
    botonEditar.textContent = "Editar reserva";
    botonEditar.addEventListener("click", () => editarReserva(reserva.id));

    const botonBorrar = document.createElement("button");
    botonBorrar.type = "button";
    botonBorrar.className = "botonEliminar";
    botonBorrar.textContent = "Eliminar reserva";
    botonBorrar.addEventListener("click", () => eliminarReserva(reserva.id));

    // Luisa: Inserta ambos botones dentro de .acciones-reserva en la tarjeta
    acciones.append(botonEditar, botonBorrar);
    tarjetaReserva.appendChild(acciones);

    listaReserva.appendChild(tarjetaReserva);
  });

  contador.textContent =
    reservas.length + (reservas.length === 1 ? " reserva" : " reservas");

  const emptyState = document.querySelector("#emptyState");
  if (emptyState) {
    emptyState.classList.toggle("d-none", reservas.length > 0);
  }
}

// ---------- Eliminar ----------
function eliminarReserva(id) {
  // Luisa: Si se elimina la reserva que estaba en edición, limpia el estado del formulario
  if (editandoId === id) resetearEstadoForm();
  reservas = reservas.filter((reserva) => reserva.id !== id);
  localStorage.setItem(CLAVE_RESERVA, JSON.stringify(reservas));
  mostrarReservas();
}

// ---------- Init ----------
function iniciarReservas() {
  cargarCanchasEnSelect();
  // Luisa: Aplica la cancha/fecha/hora preseleccionada al cargar la vista
  aplicarPreseleccion();
  mostrarReservas();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarReservas);
} else {
  iniciarReservas();
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarReservas);
} else {
  iniciarReservas();
}