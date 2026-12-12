// ============================================================
// reserva.js - Reservas conectadas al backend de ParcheGol
// Canchas:   GET   /api/canchas
// Reservas:  GET   /api/reservas/usuario/{idUsuario}  (cliente)
//            GET   /api/reservas                      (administrador)
//            POST  /api/reservas
//            PATCH /api/reservas/{codigoReserva}/cancelar
// Requiere config.js, sesion.js, api.js y auth.js cargados antes.
// ============================================================

const formularioReserva = document.querySelector("#formReserva");
const listaReserva      = document.querySelector("#listaReservas");
const contador          = document.querySelector("#contadorReservas");
const canchaSelect      = document.querySelector("#canchaSelect");
const costoInput        = document.querySelector("#valorInput");
const infoCanchaForm    = document.querySelector("#infoCanchaForm");
const clienteInput      = document.querySelector("#clienteInput");
const telefonoInput     = document.querySelector("#telefonoInput");
const fechaInput        = document.querySelector("#fechaInput");
const horaInicioInput   = document.querySelector("#horaInicioInput");
const estadoVacio       = document.querySelector("#emptyState");
const botonAgendar      = formularioReserva.querySelector('button[type="submit"]');
const contenidoBotonAgendar = botonAgendar.innerHTML;

// Duración fija de 1 hora para cada reserva desde la vista del cliente (el back acepta 1 a 8)
const DURACION_FIJA = 1;

// Días hacia adelante que se pueden reservar (hoy + 29 = 30 días en total)
const DIAS_MAXIMOS_RESERVA = 29;

// Claves que usaba la versión sin backend: ya no se leen y se borran para no dejar basura
const CLAVES_LOCALES_OBSOLETAS = ["reservas", "canchasParcheGol", "preseleccionReservaParcheGol"];

// Estados que devuelve el backend y cómo se muestran
const ESTADOS_RESERVA = {
  PENDIENTE_ANTICIPO: { texto: "Pendiente de anticipo", clase: "text-bg-warning" },
  ANTICIPO_PAGADO:    { texto: "Anticipo pagado",       clase: "text-bg-info" },
  PAGO_COMPLETO:      { texto: "Pago completo",         clase: "text-bg-success" },
  CANCELADA:          { texto: "Cancelada",             clase: "text-bg-secondary" },
};

// Campo del backend -> input del formulario (para pintar errores de validación 400)
const CAMPOS_BACKEND_RESERVA = {
  idCancha: canchaSelect,
  nombreUsuario: clienteInput,
  telefono: telefonoInput,
  fechaReserva: fechaInput,
  horaInicio: horaInicioInput,
};

// Campo que manda el backend -> texto que se muestra
const SERVICIOS_CANCHA = {
  incluyeHidratacion: "Hidratación",
  incluyePetos: "Petos",
  incluyeBalones: "Balones",
};

function serviciosDeCancha(cancha) {
  return Object.entries(SERVICIOS_CANCHA)
    .filter(([campo]) => cancha?.[campo])
    .map(([, texto]) => texto)
    .join(", ");
}

const regex = {
  nombre: /^[\p{L}][\p{L}\s.'’\-]{2,59}$/u,
  telefono: /^3\d{9}$/,
  hora: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
};

let canchas = [];
let reservas = [];
let precioCanchaActual = 0;
let guardando = false;

// ---------- Utilidades ----------

function escaparHtml(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

// Solo deja pasar imágenes http(s) o data:image (evita javascript: y similares)
function urlImagenSegura(url) {
  const valor = String(url ?? "").trim();
  if (!valor) return "";
  if (/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(valor)) return valor;
  try {
    const u = new URL(valor, window.location.href);
    return ["http:", "https:"].includes(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
}

// El backend devuelve las horas como "HH:mm:ss"; en pantalla se usan "HH:mm"
function horaCorta(hora) {
  return String(hora ?? "").slice(0, 5);
}

function formatearPesos(valor) {
  return "$ " + Number(valor || 0).toLocaleString("es-CO");
}

// Fecha de hoy en formato YYYY-MM-DD (zona local)
function hoyISO() {
  const hoy = new Date();
  return new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Fecha máxima permitida (hoy + 29 días) en formato YYYY-MM-DD
function maxFechaReservaISO() {
  const hoy = new Date();
  const local = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000);
  local.setUTCDate(local.getUTCDate() + DIAS_MAXIMOS_RESERVA);
  return local.toISOString().slice(0, 10);
}

function fechaLegible(fechaISO) {
  const [a, m, d] = String(fechaISO ?? "").split("-").map(Number);
  if (!a || !m || !d) return fechaISO ?? "";
  return new Date(a, m - 1, d).toLocaleDateString("es-CO", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

function horaAMinutos(horaStr) {
  const [horas, minutos] = String(horaStr || "").split(":").map(Number);
  if (Number.isNaN(horas) || Number.isNaN(minutos)) return null;
  return horas * 60 + minutos;
}

function minutosAHora(totalMinutos) {
  const h = String(Math.floor(totalMinutos / 60)).padStart(2, "0");
  const m = String(totalMinutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function minutosActuales() {
  const ahora = new Date();
  return ahora.getHours() * 60 + ahora.getMinutes();
}

function canchaSeleccionada() {
  return canchas.find((c) => String(c.idCancha) === String(canchaSelect.value)) ?? null;
}

function estaActiva(reserva) {
  return reserva.estadoReserva !== "CANCELADA";
}

function configurarLimitesFechaReserva() {
  fechaInput.min = hoyISO();
  fechaInput.max = maxFechaReservaISO();
}

// Limpia las claves de localStorage de la versión anterior (ya todo vive en el backend)
function limpiarDatosLocalesObsoletos() {
  CLAVES_LOCALES_OBSOLETAS.forEach((clave) => localStorage.removeItem(clave));
}

// ---------- Sesión vencida ----------

// Api.pedir ya cerró la sesión cuando responde 401; aquí se avisa y se manda a login
function manejarSesionVencida(error) {
  if (error?.status !== 401) return false;
  Auth.guardarReservaPendiente();
  Swal.fire({
    icon: "info",
    title: "Tu sesión venció",
    text: "Vuelve a iniciar sesión para continuar con tu reserva.",
    confirmButtonText: "Ir a iniciar sesión",
    allowOutsideClick: false,
  }).then(() => {
    window.location.href = "login.html";
  });
  return true;
}

// ---------- Validación ----------

const camposReserva = [
  { el: canchaSelect, validar: (v) => Boolean(v) && canchas.some((c) => String(c.idCancha) === String(v)) },
  { el: clienteInput, validar: (v) => regex.nombre.test(v.trim()) },
  { el: telefonoInput, validar: (v) => regex.telefono.test(v.trim()) },
  { el: fechaInput, validar: (v) => Boolean(v) && v >= hoyISO() && v <= maxFechaReservaISO() },
  { el: horaInicioInput, validar: (v) => regex.hora.test(v) && franjaDisponible(v) },
];

function contenedorDe(el) {
  return el.closest(".admin-field, .mb-3, .col-6, .col-7");
}

function mostrarEstadoCampo(campo, correcto, mensaje = "") {
  const contenedor = contenedorDe(campo.el);
  campo.el.classList.toggle("is-valid", correcto);
  campo.el.classList.toggle("is-invalid", !correcto);
  if (contenedor) {
    const invalido = contenedor.querySelector(".invalid-feedback");
    if (invalido) {
      // Guarda el texto original del HTML para restaurarlo después de un error del backend
      if (invalido.dataset.original === undefined) invalido.dataset.original = invalido.textContent;
      invalido.textContent = mensaje || invalido.dataset.original;
      invalido.classList.toggle("d-block", !correcto);
    }
    contenedor.querySelector(".valid-feedback")?.classList.toggle("d-block", correcto);
  }
  return correcto;
}

function validarCampo(campo) {
  return mostrarEstadoCampo(campo, campo.validar(campo.el.value));
}

function limpiarValidacionesReserva() {
  camposReserva.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    const contenedor = contenedorDe(el);
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    const invalido = contenedor?.querySelector(".invalid-feedback");
    if (invalido) {
      invalido.classList.remove("d-block");
      if (invalido.dataset.original !== undefined) invalido.textContent = invalido.dataset.original;
    }
  });
}

// Pinta en el formulario los errores por campo que manda el backend (400 con "campos")
function aplicarErroresBackend(campos = {}) {
  let alguno = false;
  Object.entries(campos).forEach(([nombre, mensaje]) => {
    const el = CAMPOS_BACKEND_RESERVA[nombre];
    const campo = camposReserva.find((c) => c.el === el);
    if (!campo) return;
    mostrarEstadoCampo(campo, false, mensaje);
    alguno = true;
  });
  if (alguno) formularioReserva.querySelector(".is-invalid")?.focus();
  return alguno;
}

camposReserva.forEach((campo) => {
  campo.el.addEventListener("blur", () => validarCampo(campo));
  ["input", "change"].forEach((evento) => {
    campo.el.addEventListener(evento, () => {
      if (campo.el.classList.contains("is-valid") || campo.el.classList.contains("is-invalid")) {
        validarCampo(campo);
      }
    });
  });
});

// ---------- Choques de horario ----------

// Devuelve el motivo por el que una franja no se puede reservar, o "" si está libre.
// Solo se conocen las reservas propias (o todas si es admin); el backend valida el resto.
function motivoFranjaOcupada(fecha, horaInicio, idCancha) {
  if (!fecha || !horaInicio) return "";

  const inicioNuevo = horaAMinutos(horaInicio);
  if (inicioNuevo === null) return "";
  const finNuevo = inicioNuevo + DURACION_FIJA * 60;

  if (fecha === hoyISO() && inicioNuevo <= minutosActuales()) return "ya pasó";

  const activasDelDia = reservas.filter((r) => estaActiva(r) && r.fechaReserva === fecha);

  const ocupadaEnCancha = activasDelDia.some((r) => {
    if (String(r.idCancha) !== String(idCancha)) return false;
    const inicio = horaAMinutos(horaCorta(r.horaInicio));
    const fin = inicio + (Number(r.duracion) || DURACION_FIJA) * 60;
    return inicioNuevo < fin && finNuevo > inicio;
  });
  if (ocupadaEnCancha) return "reservada";

  // Un cliente no puede tener dos partidos cruzados el mismo día, aunque sea en otra cancha.
  // El admin ve las reservas de todos, así que esta regla no aplica para él.
  if (!Auth.esAdmin()) {
    const cruzaConPropia = activasDelDia.some((r) => {
      const inicio = horaAMinutos(horaCorta(r.horaInicio));
      if (inicio === null) return false;
      const fin = inicio + (Number(r.duracion) || DURACION_FIJA) * 60;
      return inicioNuevo < fin && finNuevo > inicio;
    });
    if (cruzaConPropia) return "ya tienes otra reserva";
  }

  return "";
}

function franjaDisponible(horaInicio) {
  const opcion = [...horaInicioInput.options].find((o) => o.value === horaInicio);
  return Boolean(opcion) && !opcion.disabled;
}

// ---------- Franjas horarias ----------

// Genera franjas de 1 hora dentro del horario de la cancha (desde la apertura hasta
// la última hora completa antes del cierre) y deshabilita las que no se pueden usar
function cargarFranjasHorarias(valorDeseado = horaInicioInput.value) {
  const cancha = canchaSeleccionada();
  horaInicioInput.innerHTML = "";

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.disabled = true;
  placeholder.selected = true;
  horaInicioInput.appendChild(placeholder);

  if (!cancha) {
    placeholder.textContent = "Selecciona primero una cancha";
    horaInicioInput.disabled = true;
    return;
  }

  const apertura = horaAMinutos(horaCorta(cancha.horaApertura));
  const cierre = horaAMinutos(horaCorta(cancha.horaCierre));
  horaInicioInput.disabled = false;

  if (apertura === null || cierre === null || cierre - apertura < DURACION_FIJA * 60) {
    placeholder.textContent = "Esta cancha no tiene horario disponible";
    horaInicioInput.disabled = true;
    return;
  }

  placeholder.textContent = "Selecciona un horario";
  const fecha = fechaInput.value;
  let seleccionada = false;

  for (let actual = apertura; actual + DURACION_FIJA * 60 <= cierre; actual += 60) {
    const inicio = minutosAHora(actual);
    const fin = minutosAHora(actual + DURACION_FIJA * 60);
    const motivo = motivoFranjaOcupada(fecha, inicio, cancha.idCancha);

    const opcion = document.createElement("option");
    opcion.value = inicio;
    opcion.textContent = motivo ? `${inicio} - ${fin} (${motivo})` : `${inicio} - ${fin}`;
    opcion.disabled = Boolean(motivo);

    if (!motivo && valorDeseado === inicio) {
      opcion.selected = true;
      seleccionada = true;
    }
    horaInicioInput.appendChild(opcion);
  }

  if (!seleccionada) horaInicioInput.value = "";

  // Si el campo ya mostraba validación, se recalcula con las nuevas franjas
  if (horaInicioInput.classList.contains("is-valid") || horaInicioInput.classList.contains("is-invalid")) {
    validarCampo(camposReserva.find((c) => c.el === horaInicioInput));
  }
}

// ---------- Canchas ----------

function mostrarInfoCancha(cancha) {
  if (!infoCanchaForm) return;
  if (!cancha) {
    infoCanchaForm.textContent = "";
    infoCanchaForm.classList.add("d-none");
    return;
  }
  const servicios = serviciosDeCancha(cancha);
  const partes = [
    cancha.descripcion,
    `Horario: ${horaCorta(cancha.horaApertura)} - ${horaCorta(cancha.horaCierre)}`,
    cancha.cantidadJugadores ? `Hasta ${cancha.cantidadJugadores} jugadores` : "",
    cancha.ubicacion ? `Ubicación: ${cancha.ubicacion}` : "",
    servicios ? `Incluye: ${servicios}` : "",
    `${formatearPesos(cancha.precio)} / hora`,
  ].filter(Boolean);
  infoCanchaForm.textContent = partes.join(" · ");
  infoCanchaForm.classList.remove("d-none");
}

function actualizarCostoTotal() {
  const total = precioCanchaActual * DURACION_FIJA;
  costoInput.textContent = formatearPesos(total);
  return total;
}

function seleccionarCancha(idCancha) {
  canchaSelect.value = idCancha ?? "";
  const cancha = canchaSeleccionada();
  if (!cancha) canchaSelect.value = "";
  precioCanchaActual = Number(cancha?.precio) || 0;
  mostrarInfoCancha(cancha);
  actualizarCostoTotal();
  cargarFranjasHorarias();
}

function ponerMensajeEnSelectCanchas(texto) {
  canchaSelect.innerHTML = "";
  const opcion = document.createElement("option");
  opcion.value = "";
  opcion.disabled = true;
  opcion.selected = true;
  opcion.textContent = texto;
  canchaSelect.appendChild(opcion);
  canchaSelect.disabled = true;
}

function cargarCanchasEnSelect() {
  if (canchas.length === 0) {
    ponerMensajeEnSelectCanchas("No hay canchas registradas");
    return;
  }
  ponerMensajeEnSelectCanchas("Selecciona una cancha");
  canchaSelect.disabled = false;
  canchas.forEach((cancha) => {
    const opcion = document.createElement("option");
    opcion.value = cancha.idCancha;
    opcion.textContent = cancha.categoria
      ? `${cancha.nombreCancha} - ${cancha.categoria}`
      : cancha.nombreCancha;
    canchaSelect.appendChild(opcion);
  });
}

async function cargarCanchas() {
  ponerMensajeEnSelectCanchas("Cargando canchas…");
  try {
    const datos = await Api.pedir("/api/canchas");
    canchas = Array.isArray(datos) ? datos : [];
    cargarCanchasEnSelect();
    return true;
  } catch (error) {
    if (manejarSesionVencida(error)) return false;
    canchas = [];
    ponerMensajeEnSelectCanchas("No se pudieron cargar las canchas");
    Swal.fire({
      icon: "error",
      title: "No se pudieron cargar las canchas",
      text: error.message,
      confirmButtonText: "Reintentar",
    }).then((r) => {
      if (r.isConfirmed) iniciarReservas();
    });
    return false;
  }
}

canchaSelect.addEventListener("change", () => {
  seleccionarCancha(canchaSelect.value);
  const campo = camposReserva.find((c) => c.el === canchaSelect);
  if (canchaSelect.classList.contains("is-valid") || canchaSelect.classList.contains("is-invalid")) {
    validarCampo(campo);
  }
});

// Al cambiar la fecha cambian las franjas ocupadas o pasadas
fechaInput.addEventListener("change", () => cargarFranjasHorarias());

// ---------- Reservas: carga y render ----------

function rutaReservas() {
  if (Auth.esAdmin()) return "/api/reservas";
  const idUsuario = Sesion.leerPerfil()?.id;
  return idUsuario ? `/api/reservas/usuario/${encodeURIComponent(idUsuario)}` : null;
}

function mostrarCargandoReservas() {
  estadoVacio?.classList.add("d-none");
  contador.textContent = "Cargando…";
  listaReserva.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border text-success mb-3" role="status" aria-hidden="true"></div>
      <p class="mb-0">Cargando tus reservas…</p>
    </div>`;
}

function mostrarErrorReservas(mensaje) {
  estadoVacio?.classList.add("d-none");
  contador.textContent = "Sin conexión";
  listaReserva.innerHTML = `
    <div class="text-center py-5">
      <i class="bi bi-wifi-off display-5 text-muted d-block mb-3"></i>
      <p class="text-muted mb-3">${escaparHtml(mensaje)}</p>
      <button type="button" class="btn btn-outline-success btn-sm" id="btnReintentarReservas">
        <i class="bi bi-arrow-clockwise me-1"></i> Reintentar
      </button>
    </div>`;
  listaReserva.querySelector("#btnReintentarReservas").addEventListener("click", cargarReservas);
}

async function cargarReservas() {
  const ruta = rutaReservas();
  if (!ruta) {
    mostrarErrorReservas("No se encontró tu usuario en la sesión. Vuelve a iniciar sesión.");
    return;
  }
  mostrarCargandoReservas();
  try {
    const datos = await Api.pedir(ruta);
    reservas = Array.isArray(datos) ? datos : [];
    mostrarReservas();
    cargarFranjasHorarias(); // las reservas cambian qué franjas están ocupadas
  } catch (error) {
    if (manejarSesionVencida(error)) return;
    mostrarErrorReservas(error.message);
  }
}

// Activas primero (por fecha y hora), canceladas al final
function ordenarReservas(lista) {
  return [...lista].sort((a, b) => {
    if (estaActiva(a) !== estaActiva(b)) return estaActiva(a) ? -1 : 1;
    const claveA = `${a.fechaReserva} ${horaCorta(a.horaInicio)}`;
    const claveB = `${b.fechaReserva} ${horaCorta(b.horaInicio)}`;
    return claveA.localeCompare(claveB);
  });
}

function crearTarjetaReserva(reserva) {
  const tarjeta = document.createElement("div");
  tarjeta.className = "tarjeta";

  const cancha = canchas.find((c) => String(c.idCancha) === String(reserva.idCancha));
  const foto = urlImagenSegura(cancha?.fotoCancha);
  const estado = ESTADOS_RESERVA[reserva.estadoReserva] ?? {
    texto: reserva.estadoReserva || "Sin estado",
    clase: "text-bg-secondary",
  };
  const nombreCancha = reserva.nombreCancha || cancha?.nombreCancha || "Cancha";
  const horario = cancha ? `${horaCorta(cancha.horaApertura)} - ${horaCorta(cancha.horaCierre)}` : "";
  const duracion = Number(reserva.duracion) || DURACION_FIJA;

  const servicios = serviciosDeCancha(cancha);

  tarjeta.innerHTML = `
    ${foto ? `<img src="${escaparHtml(foto)}" alt="Foto de ${escaparHtml(nombreCancha)}" class="reserva-cancha-img">` : ""}
    <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
      <span class="badge ${estado.clase} rounded-pill">${escaparHtml(estado.texto)}</span>
      <small class="text-muted">Código #${escaparHtml(reserva.codigoReserva)}</small>
    </div>
    <p class="cancha">Cancha reservada: ${escaparHtml(nombreCancha)}${cancha?.categoria ? ` (${escaparHtml(cancha.categoria)})` : ""}</p>
    ${horario ? `<p class="horario-cancha">Horario de la cancha: ${escaparHtml(horario)}</p>` : ""}
    ${servicios ? `<p class="servicios-cancha">Incluye: ${escaparHtml(servicios)}</p>` : ""}
    <p class="nombresuario">Nombre del usuario: ${escaparHtml(reserva.nombreUsuario)}</p>
    <p class="telefono">Número de teléfono: ${escaparHtml(reserva.telefono)}</p>
    <p class="fecha">Fecha de reserva: ${escaparHtml(fechaLegible(reserva.fechaReserva))}</p>
    <p class="horainicio">Hora de inicio del partido: ${escaparHtml(horaCorta(reserva.horaInicio))}</p>
    <p class="duracion">Duración del partido: ${duracion} ${duracion === 1 ? "hora" : "horas"}</p>
  `;

  const costo = document.createElement("p");
  costo.textContent = "El costo total es: " + formatearPesos(reserva.costo);
  tarjeta.appendChild(costo);

  // No existe edición en el backend: solo se puede cancelar mientras no esté cancelada
  if (estaActiva(reserva)) {
    const acciones = document.createElement("div");
    acciones.className = "acciones-reserva";

    const botonCancelar = document.createElement("button");
    botonCancelar.type = "button";
    botonCancelar.className = "botonEliminar";
    botonCancelar.textContent = "Cancelar reserva";
    botonCancelar.addEventListener("click", () => cancelarReserva(reserva, botonCancelar));

    acciones.appendChild(botonCancelar);
    tarjeta.appendChild(acciones);
  }

  return tarjeta;
}

function mostrarReservas() {
  listaReserva.innerHTML = "";
  const activasLista = ordenarReservas(reservas).filter(estaActiva);

  activasLista.forEach((reserva) => {
    listaReserva.appendChild(crearTarjetaReserva(reserva));
  });

  const activas = activasLista.length;
  contador.textContent = activas + (activas === 1 ? " reserva activa" : " reservas activas");
  estadoVacio?.classList.toggle("d-none", activas > 0);
}

// ---------- Cancelar ----------

async function cancelarReserva(reserva, boton) {
  const confirmacion = await Swal.fire({
    icon: "warning",
    title: "¿Cancelar esta reserva?",
    text: `${reserva.nombreCancha ?? "Cancha"} · ${fechaLegible(reserva.fechaReserva)} a las ${horaCorta(reserva.horaInicio)}`,
    showCancelButton: true,
    confirmButtonText: "Sí, cancelar",
    cancelButtonText: "No, mantener",
    confirmButtonColor: "#dc3545",
  });
  if (!confirmacion.isConfirmed) return;

  boton.disabled = true;
  boton.textContent = "Cancelando…";

  try {
    const actualizada = await Api.pedir(
      `/api/reservas/${encodeURIComponent(reserva.codigoReserva)}/cancelar`,
      { metodo: "PATCH" }
    );
    reservas = reservas.map((r) =>
      r.codigoReserva === reserva.codigoReserva
        ? (actualizada?.codigoReserva ? actualizada : { ...r, estadoReserva: "CANCELADA" })
        : r
    );
    mostrarReservas();
    cargarFranjasHorarias(); // la franja vuelve a quedar libre
    Swal.fire({
      icon: "success",
      title: "Reserva cancelada",
      timer: 1600,
      showConfirmButton: false,
    });
  } catch (error) {
    if (manejarSesionVencida(error)) return;
    boton.disabled = false;
    boton.textContent = "Cancelar reserva";
    Swal.fire({ icon: "error", title: "No se pudo cancelar", text: error.message });
  }
}

// ---------- Crear reserva ----------

function ponerBotonOcupado(ocupado) {
  guardando = ocupado;
  botonAgendar.disabled = ocupado;
  botonAgendar.innerHTML = ocupado
    ? '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span><span>Agendando…</span>'
    : contenidoBotonAgendar;
}

formularioReserva.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (guardando) return;

  if (!camposReserva.map(validarCampo).every(Boolean)) {
    formularioReserva.querySelector(".is-invalid")?.focus();
    return;
  }

  const cancha = canchaSeleccionada();
  const motivo = motivoFranjaOcupada(fechaInput.value, horaInicioInput.value, cancha.idCancha);
  if (motivo) {
    Swal.fire({
      icon: "warning",
      title: "Horario no disponible",
      text: motivo === "ya tienes otra reserva"
        ? "Ya tienes una reserva activa que se cruza con ese horario ese día."
        : "Esa franja ya no está disponible. Elige otra.",
    });
    cargarFranjasHorarias();
    return;
  }

  // ReservaRequest: el costo, el usuario y el estado los pone el backend
  const cuerpo = {
    idCancha: Number(cancha.idCancha),
    nombreUsuario: clienteInput.value.trim(),
    telefono: telefonoInput.value.trim(),
    fechaReserva: fechaInput.value,
    horaInicio: horaInicioInput.value,
    duracion: DURACION_FIJA,
  };

  ponerBotonOcupado(true);
  try {
    const creada = await Api.pedir("/api/reservas", { metodo: "POST", cuerpo });

    if (creada?.codigoReserva) {
      reservas.push(creada);
    } else {
      await cargarReservas();
    }
    mostrarReservas();
    formularioReserva.reset(); // el listener de "reset" deja el formulario limpio

    Swal.fire({
      icon: "success",
      title: "Reserva creada",
      html: `
        ${escaparHtml(creada?.nombreCancha ?? cancha.nombreCancha)}<br>
        ${escaparHtml(fechaLegible(cuerpo.fechaReserva))} a las ${escaparHtml(cuerpo.horaInicio)}<br>
        <strong>Total: ${escaparHtml(formatearPesos(creada?.costo ?? precioCanchaActual * DURACION_FIJA))}</strong><br>
        <small class="text-muted">Estado: ${escaparHtml(ESTADOS_RESERVA[creada?.estadoReserva]?.texto ?? "Pendiente de anticipo")}</small>`,
    });
  } catch (error) {
    if (manejarSesionVencida(error)) return;
    if (!aplicarErroresBackend(error.campos)) {
      Swal.fire({ icon: "error", title: "No se pudo crear la reserva", text: error.message });
    }
    // Si el error fue por choque de horario, refresca para reflejar lo que hay en la base
    if (error.status === 400 || error.status === 409) cargarFranjasHorarias();
  } finally {
    ponerBotonOcupado(false);
  }
});

// ---------- Limpiar formulario ----------

// Nombre y teléfono salen del perfil de la sesión (GET /api/usuarios/yo al iniciar sesión)
function autocompletarDatosUsuario() {
  const perfil = Sesion.leerPerfil();
  if (!perfil) return;
  if (!clienteInput.value.trim() && perfil.nombre) clienteInput.value = perfil.nombre;
  if (!telefonoInput.value.trim() && perfil.telefono) telefonoInput.value = perfil.telefono;
}

function resetearEstadoForm() {
  configurarLimitesFechaReserva();
  seleccionarCancha("");
  autocompletarDatosUsuario();
}

formularioReserva.addEventListener("reset", () => {
  // Espera a que el navegador termine de limpiar los inputs
  setTimeout(() => {
    limpiarValidacionesReserva();
    resetearEstadoForm();
  }, 0);
});

// ---------- Preselección desde el catálogo o la reserva rápida ----------

// Lee ?cancha=ID&fecha=YYYY-MM-DD&hora=HH:mm (solo URL; ya no se usa localStorage)
function aplicarPreseleccion() {
  const params = new URLSearchParams(window.location.search);

  const fecha = params.get("fecha") ?? "";
  if (fecha && fecha >= hoyISO() && fecha <= maxFechaReservaISO()) {
    fechaInput.value = fecha;
  }

  const hora = horaCorta(params.get("hora") ?? "");
  seleccionarCancha(params.get("cancha") ?? "");
  if (canchaSelect.value && regex.hora.test(hora)) {
    cargarFranjasHorarias(hora);
  }
}

// ---------- Init ----------

async function iniciarReservas() {
  // Si no hay sesión, auth.js ya está redirigiendo a login
  if (!Auth.estaAutenticado()) return;

  limpiarDatosLocalesObsoletos();
  configurarLimitesFechaReserva();
  autocompletarDatosUsuario();
  seleccionarCancha("");

  // Las canchas van primero: la preselección y las fotos de las tarjetas dependen de ellas
  const canchasCargadas = await cargarCanchas();
  if (canchasCargadas) aplicarPreseleccion();
  await cargarReservas();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarReservas);
} else {
  iniciarReservas();
}