// ============================================================
// reserva.js - Reservas dinámicas desde el catálogo de canchas
// (Unificado: preselección/edición/info de cancha + reglas de 29 días, 1h fija, franjas, conflicto diario y datos de usuario)
// ============================================================

const formularioReserva = document.querySelector("#formReserva");
const listaReserva     = document.querySelector("#listaReservas");
const contador         = document.querySelector("#contadorReservas");
const canchaSelect     = document.querySelector("#canchaSelect");
const costoInput       = document.querySelector("#valorInput");
// Referencia al cuadro de información de la cancha en el formulario
const infoCanchaForm   = document.querySelector("#infoCanchaForm");

// Duración fija de 1 hora para cada reserva desde la vista del cliente
const DURACION_FIJA = 1;

const CLAVE_CANCHA         = "canchasParcheGol";
const CLAVE_RESERVA        = "reservas";
// Clave compartida con catálogo para recibir cancha preseleccionada y datos de reserva rápida
const CLAVE_PRESELECCION   = "preseleccionReservaParcheGol";
// Claves de sesión y registro de usuarios definidas en auth.js
const CLAVE_SESION_USUARIO = "sesionParcheGol";
const CLAVE_USUARIOS_REG   = "usuariosParcheGol";

// Diccionario para convertir claves booleanas de servicios en etiquetas legibles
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
};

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

// Helper: fecha máxima permitida (hoy + 29 días = 30 días en total) en formato YYYY-MM-DD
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

// Formatea minutos desde las 00:00 como "HH:MM"
function minutosAHora(totalMinutos) {
  const h = String(Math.floor(totalMinutos / 60)).padStart(2, "0");
  const m = String(totalMinutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

// Genera opciones de franjas de 1 hora ("09:00 - 10:00" hasta "20:00 - 21:00") con value "HH:MM"
// Por defecto no deja ninguna hora seleccionada para exigir que el usuario elija una
function cargarFranjasHorarias(valorSeleccionado = "") {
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
    if (valorSeleccionado && horaInicioStr === valorSeleccionado) {
      opcion.selected = true;
    }
    horaInicioInput.appendChild(opcion);
  }
}

// Verifica si ya existe una reserva en la misma fecha cuya hora coincida o se cruce con el rango nuevo
function tieneReservaEnMismaHoraMismoDia(fecha, horaInicio, duracionHoras = DURACION_FIJA, excluirId = null) {
  const inicioNuevo = horaAMinutos(horaInicio);
  const durNuevo = Number(duracionHoras) || DURACION_FIJA;
  if (inicioNuevo === null) return false;
  const finNuevo = inicioNuevo + durNuevo * 60;

  return reservas.some((r) => {
    if (excluirId !== null && r.id === excluirId) return false;
    if (r.fecha !== fecha) return false;
    const inicioExistente = horaAMinutos(r.horaInicio);
    const durExistente = Number(r.duracion) || DURACION_FIJA;
    if (inicioExistente === null) return false;
    const finExistente = inicioExistente + durExistente * 60;

    return r.horaInicio === horaInicio || (inicioNuevo < finExistente && finNuevo > inicioExistente);
  });
}

// Lee nombre y teléfono del usuario autenticado desde sesionParcheGol y completa el teléfono desde usuariosParcheGol
function obtenerDatosUsuarioActual() {
  try {
    const rawSesion =
      localStorage.getItem(CLAVE_SESION_USUARIO) ||
      sessionStorage.getItem(CLAVE_SESION_USUARIO);
    if (!rawSesion) return { nombreUsuario: "", telefono: "" };

    const sesion = JSON.parse(rawSesion);
    const fuente = sesion?.usuario || sesion?.user || sesion || {};

    let nombre = String(
      fuente.nombre || fuente.nombreUsuario || fuente.usuario || fuente.name || ""
    ).trim();
    let telefono = String(
      fuente.telefono || fuente.celular || fuente.phone || fuente.telefonoContacto || ""
    ).trim();

    // Cruza con usuariosParcheGol para obtener el teléfono del usuario registrado
    const usuarios = JSON.parse(localStorage.getItem(CLAVE_USUARIOS_REG) || "[]");
    if (Array.isArray(usuarios) && usuarios.length > 0) {
      const encontrado = usuarios.find(
        (u) =>
          (fuente.id && String(u.id) === String(fuente.id)) ||
          (fuente.email &&
            String(u.email || "").trim().toLowerCase() ===
              String(fuente.email).trim().toLowerCase()) ||
          (nombre &&
            String(u.nombre || u.nombreUsuario || "").trim().toLowerCase() ===
              nombre.toLowerCase())
      );
      if (encontrado) {
        nombre = nombre || String(encontrado.nombre || encontrado.nombreUsuario || "").trim();
        if (!telefono) {
          telefono = String(
            encontrado.telefono || encontrado.celular || encontrado.phone || ""
          ).trim();
        }
      }
    }

    return { nombreUsuario: nombre, telefono };
  } catch {
    return { nombreUsuario: "", telefono: "" };
  }
}

// Autocompleta #clienteInput y #telefonoInput si están vacíos usando datos extra o la sesión activa
function autocompletarDatosUsuario(datosExtra = {}) {
  const usuarioSesion = obtenerDatosUsuarioActual();
  const nombre = String(datosExtra.nombreUsuario || usuarioSesion.nombreUsuario || "").trim();
  const telefono = String(datosExtra.telefono || usuarioSesion.telefono || "").trim();

  if (clienteInput && !clienteInput.value.trim() && nombre) {
    clienteInput.value = nombre;
  }
  if (telefonoInput && !telefonoInput.value.trim() && telefono) {
    telefonoInput.value = telefono;
  }
}

const camposReserva = [
  { el: canchaSelect, validar: (v) => Boolean(v) && canchas.some((c) => c.id == v) },
  { el: clienteInput, validar: (v) => regex.nombre.test(v.trim()) },
  { el: telefonoInput, validar: (v) => regex.telefono.test(v.trim()) },
  {
    el: fechaInput,
    // Valida que la fecha esté dentro del rango permitido (hoy hasta +29 días)
    validar: (v) => Boolean(v) && v >= hoyISO() && v <= maxFechaReservaISO(),
  },
  {
    el: horaInicioInput,
    validar: (v) => regex.hora.test(v) && v >= RANGO_HORARIO.minimo && v <= RANGO_HORARIO.maximo,
  },
];

function mostrarEstadoCampo(campo, correcto) {
  // Soporta .admin-field, .mb-3 y .col-6 / .col-7 como contenedores de validación
  const contenedor = campo.el.closest(".admin-field, .mb-3, .col-6, .col-7");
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
let preseleccionActual = null;
let editandoId = null;

function formatearPesos(valor) {
  return "$ " + Number(valor).toLocaleString("es-CO");
}

function formatearServicios(servicios) {
  if (!servicios) return "";
  if (typeof servicios === "string") return servicios;
  if (Array.isArray(servicios)) return servicios.join(" · ");
  return Object.entries(servicios)
    .filter(([, ok]) => Boolean(ok))
    .map(([k]) => SERVICIOS_LABEL[k] || k)
    .join(" · ");
}

function obtenerHorario(c, extra = {}) {
  if (c?.disponibilidad?.horaInicio && c?.disponibilidad?.horaFin) {
    return `${c.disponibilidad.horaInicio} - ${c.disponibilidad.horaFin}`;
  }
  return c?.horario || extra.canchaHorario || "";
}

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

// Aplica cancha, fecha, hora y datos de usuario enviados desde catálogo, Reserva rápida o sesión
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
  if (hora) {
    cargarFranjasHorarias(hora);
    horaInicioInput.value = hora;
  } else {
    horaInicioInput.value = "";
  }

  // Rellena nombre y teléfono del usuario autenticado al abrir reserva.html
  autocompletarDatosUsuario(d || {});

  if (raw) localStorage.removeItem(CLAVE_PRESELECCION);
  actualizarCostoTotal();
}

// Como la duración es fija de 1 hora, el costo total corresponde a 1 hora de la cancha
function actualizarCostoTotal() {
  const total = precioCanchaActual * DURACION_FIJA;
  costoInput.textContent = formatearPesos(total);
  return total;
}

function limpiarValidacionesReserva() {
  camposReserva.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    const contenedor = el.closest(".admin-field, .mb-3, .col-6, .col-7");
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    contenedor?.querySelector(".invalid-feedback")?.classList.remove("d-block");
  });
}

function resetearEstadoForm() {
  editandoId = null;
  preseleccionActual = null;
  configurarLimitesFechaReserva();
  cargarFranjasHorarias("");
  horaInicioInput.value = "";
  precioCanchaActual = 0;
  mostrarInfoCancha(null);
  // Restaura nombre y teléfono del usuario en sesión tras limpiar o guardar
  autocompletarDatosUsuario();
  actualizarCostoTotal();
}

formularioReserva.addEventListener("reset", () => {
  setTimeout(() => {
    limpiarValidacionesReserva();
    resetearEstadoForm();
  }, 0);
});

// ---------- Cambio de cancha ----------
canchaSelect.addEventListener("change", function () {
  const opcion = canchaSelect.selectedOptions[0];
  const canchaObj = canchas.find((c) => c.id == canchaSelect.value);
  precioCanchaActual = Number(canchaObj?.precio ?? opcion?.dataset.precio) || 0;
  mostrarInfoCancha(canchaObj);
  actualizarCostoTotal();
  const campo = camposReserva.find((c) => c.el === canchaSelect);
  if (canchaSelect.classList.contains("is-valid") || canchaSelect.classList.contains("is-invalid")) {
    validarCampo(campo);
  }
});

// Carga una reserva confirmada en el formulario para editarla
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
    precioCanchaActual = Number(r.costo) / (Number(r.duracion) || DURACION_FIJA) || 0;
  }

  mostrarInfoCancha(canchaObj, r);
  clienteInput.value = r.nombreUsuario;
  telefonoInput.value = r.telefono;
  fechaInput.value = r.fecha;
  cargarFranjasHorarias(r.horaInicio);
  horaInicioInput.value = r.horaInicio;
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

  const duracion = DURACION_FIJA;

  // Impide tener dos reservas en la misma hora/franja el mismo día (excluyendo la actual si se edita)
  if (tieneReservaEnMismaHoraMismoDia(fechaInput.value, horaInicioInput.value, duracion, editandoId)) {
    Swal.fire({
      icon: "warning",
      title: "Horario no disponible",
      text: "Ya existe una reserva en la misma hora y el mismo día. Solo se permite una hora de juego por día sin repetir horario.",
    });
    return;
  }

  const costoTotal = precioCanchaActual * duracion;
  const canchaObj = canchas.find((c) => c.id == canchaSelect.value);
  const eraEdicion = editandoId !== null;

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

  if (eraEdicion) {
    reservas = reservas.map((r) => (r.id === editandoId ? { ...r, ...datos } : r));
  } else {
    reservas.push({ id: Date.now(), ...datos });
  }

  localStorage.setItem(CLAVE_RESERVA, JSON.stringify(reservas));
  mostrarReservas();
  formularioReserva.reset();
  limpiarValidacionesReserva();
  resetearEstadoForm();

  Swal.fire({
    icon: "success",
    title: eraEdicion ? "Reserva actualizada" : "Reserva creada",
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

    const canchaObj = canchas.find((c) => String(c.id) === String(reserva.canchaId));
    const foto = reserva.canchaImagen || canchaObj?.imagen || "";
    const servicios = reserva.canchaServicios || formatearServicios(canchaObj?.servicios);
    const horario = reserva.canchaHorario || obtenerHorario(canchaObj);

    tarjetaReserva.innerHTML = `
      ${foto ? `<img src="${foto}" alt="Foto de ${reserva.cancha}" class="reserva-cancha-img">` : ""}
      <p class="cancha">Cancha reservada: ${reserva.cancha}${reserva.canchaCategoria ? ` (${reserva.canchaCategoria})` : ""}</p>
      ${horario ? `<p class="horario-cancha">Horario: ${horario}</p>` : ""}
      ${servicios ? `<p class="servicios-cancha">Incluye: ${servicios}</p>` : ""}
      <p class="nombresuario">Nombre del usuario: ${reserva.nombreUsuario}</p>
      <p class="telefono">Número de teléfono: ${reserva.telefono}</p>
      <p class="fecha">Fecha de reserva: ${reserva.fecha}</p>
      <p class="horainicio">Hora de inicio del partido: ${reserva.horaInicio}</p>
      <p class="duracion">Duración del partido: ${reserva.duracion} hora</p>
    `;

    const costo = document.createElement("p");
    costo.textContent = "El costo total es: " + formatearPesos(reserva.costo);
    tarjetaReserva.appendChild(costo);

    const acciones = document.createElement("div");
    acciones.className = "acciones-reserva";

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
  if (editandoId === id) resetearEstadoForm();
  reservas = reservas.filter((reserva) => reserva.id !== id);
  localStorage.setItem(CLAVE_RESERVA, JSON.stringify(reservas));
  mostrarReservas();
}

// ---------- Init ----------
function iniciarReservas() {
  configurarLimitesFechaReserva();
  cargarFranjasHorarias("");
  cargarCanchasEnSelect();
  aplicarPreseleccion();
  mostrarReservas();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarReservas);
} else {
  iniciarReservas();
}