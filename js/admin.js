// ============================================================
// PARCHEGOL - Administración del catálogo de canchas
// Conectado al backend: GET/POST/PUT/DELETE /api/canchas
// Requiere config.js, sesion.js, api.js y auth.js cargados antes.
// ============================================================

const form = document.getElementById("formCancha");
const listaCanchas = document.getElementById("listaCanchas");
// El borrador sigue en localStorage: es solo estado del formulario, no datos del negocio
const CLAVE_BORRADOR = "borradorCancha";
const botonSubmit = form.querySelector('button[type="submit"], button:not([type])');
const contenidoSubmit = botonSubmit.innerHTML;
const CONTENIDO_EDITAR = '<i class="bi bi-check-circle me-2"></i>Guardar cambios';

let idEnEdicion = null;   // null = creando, con valor = idCancha que se edita
let imagenActual = null;  // fotoCancha (Base64) de la cancha que se edita

const MENSAJE_IMAGEN = "Selecciona una imagen JPG, PNG o WEBP de máximo 5 MB.";
const MENSAJE_IMAGEN_DUPLICADA = "Esta imagen ya está registrada en otra cancha. Elige una diferente.";
let lecturaImagenId = 0;  // evita que una lectura vieja pise a la más reciente

// Rango permitido de apertura y cierre
const RANGO_HORARIO = {
  minimo: "09:00",
  maximo: "20:00",
};

const TAMANO_MAXIMO_IMAGEN = 5 * 1024 * 1024; // 5 MB (archivo original)
const EXTENSION_IMAGEN = /\.(jpe?g|png|webp)$/i;
// La imagen se comprime antes de enviarla para no volver lento GET /api/canchas
const IMAGEN_LADO_MAXIMO = 1280;
const IMAGEN_CALIDAD = 0.8;

// Expresiones regulares (iguales o más estrictas que CanchaRequest del backend)
const regex = {
  titulo: /^[\p{L}\p{N}][\p{L}\p{N}\s.'’()\-]{2,49}$/u,
  descripcion: /^[\s\S]{20,300}$/,
  categoria: /^(Fútbol 5|Fútbol 7|Microfútbol)$/,
  hora: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
  capacidad: /^(?:[2-9]|[1-9]\d|100)$/, // backend: @Min(2)
  ubicacion: /^[\p{L}\p{N}][\p{L}\p{N}\s.,#°º\-/]{3,99}$/u,
  precio: /^(?:[1-9]\d{3}|[1-9]\d{4}|[1-2]\d{5}|300000)$/,
  maps: /^https?:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps(?:[/?#]|$)|maps\.google\.[a-z.]+(?:[/?#]|$)|maps\.app\.goo\.gl(?:[/?#]|$)|goo\.gl\/maps(?:[/?#]|$))/i,
};

const elementos = {
  imagen: document.getElementById("imagen"),
  vistaPrevia: document.getElementById("vistaPrevia"),
  placeholderImagen: document.getElementById("placeholderImagen"),
  titulo: document.getElementById("tituloCancha"),
  descripcion: document.getElementById("descripcion"),
  categoria: document.getElementById("categoria"),
  horaInicio: document.getElementById("horaInicio"),
  horaFin: document.getElementById("horaFin"),
  capacidad: document.getElementById("capacidad"),
  ubicacion: document.getElementById("ubicacion"),
  precio: document.getElementById("precio"),
  maps: document.getElementById("enlaceMaps"),
  lista: document.getElementById("listaCanchas"),
  estadoVacio: document.getElementById("estadoVacio"),
  contadorCanchas: document.getElementById("contadorCanchas"),
  contadorDescripcion: document.getElementById("contadorDescripcion"),
};

// Nombre del campo en el backend -> input del formulario (para pintar error.campos)
const CAMPOS_BACKEND = {
  nombreCancha: elementos.titulo,
  descripcion: elementos.descripcion,
  categoria: elementos.categoria,
  precio: elementos.precio,
  horaApertura: elementos.horaInicio,
  horaCierre: elementos.horaFin,
  cantidadJugadores: elementos.capacidad,
  ubicacion: elementos.ubicacion,
  enlaceUbicacion: elementos.maps,
  fotoCancha: elementos.imagen,
};

[elementos.horaInicio, elementos.horaFin].forEach((input) => {
  input.min = RANGO_HORARIO.minimo;
  input.max = RANGO_HORARIO.maximo;
});

// Canchas tal como las devuelve GET /api/canchas (CanchaResponse)
let canchas = [];
let urlImagenSeleccionada = null;
let imagenPreparada = null; // { archivo, base64 } para no comprimir dos veces

const campos = [
  {
    el: elementos.titulo,
    validar: (valor) => regex.titulo.test(valor.trim()) && !tituloDuplicado(valor),
    mensajeInvalido: (valor) =>
      regex.titulo.test(valor.trim()) && tituloDuplicado(valor)
        ? "Ya existe una cancha con ese nombre. Usa otro."
        : null,
  },
  { el: elementos.descripcion, validar: (valor) => regex.descripcion.test(valor.trim()) },
  { el: elementos.categoria, validar: (valor) => regex.categoria.test(valor) },
  {
    el: elementos.horaInicio,
    validar: (valor) => esHoraValida(valor) && valor < elementos.horaFin.value,
  },
  {
    el: elementos.horaFin,
    validar: (valor) => esHoraValida(valor) && valor > elementos.horaInicio.value,
  },
  { el: elementos.capacidad, validar: (valor) => regex.capacidad.test(valor.trim()) },
  { el: elementos.ubicacion, validar: (valor) => regex.ubicacion.test(valor.trim()) },
  { el: elementos.precio, validar: (valor) => regex.precio.test(valor.trim()) },
  { el: elementos.maps, validar: (valor) => regex.maps.test(valor.trim()) },
];

function esHoraValida(valor) {
  return regex.hora.test(valor) && valor >= RANGO_HORARIO.minimo && valor <= RANGO_HORARIO.maximo;
}

// El backend devuelve las horas como "HH:mm:ss"; el input type="time" usa "HH:mm"
function horaCorta(hora) {
  return String(hora ?? "").slice(0, 5);
}

// Compara nombres sin distinguir mayúsculas, tildes ni espacios sobrantes.
function normalizarTexto(texto) {
  return String(texto ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function tituloDuplicado(valor) {
  const titulo = normalizarTexto(valor);
  if (!titulo) return false;
  return canchas.some(
    (cancha) => cancha.idCancha !== idEnEdicion && normalizarTexto(cancha.nombreCancha) === titulo
  );
}

function imagenDuplicada(imagenBase64) {
  if (!imagenBase64) return false;
  return canchas.some(
    (cancha) => cancha.idCancha !== idEnEdicion && cancha.fotoCancha === imagenBase64
  );
}

// Reduce la imagen (máx. 1280 px, JPEG 80 %) y la devuelve en Base64
function comprimirImagen(archivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, IMAGEN_LADO_MAXIMO / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; // fondo blanco para PNG con transparencia
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", IMAGEN_CALIDAD));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

async function obtenerImagenPreparada(archivo) {
  if (imagenPreparada?.archivo === archivo) return imagenPreparada.base64;
  const base64 = await comprimirImagen(archivo);
  imagenPreparada = { archivo, base64 };
  return base64;
}

// El feedback base se guarda para poder restaurarlo cuando el error cambia.
const mensajesBase = new WeakMap();

function mostrarEstadoCampo(campo, correcto, mensaje) {
  const contenedor = campo.el.closest(".admin-field");
  campo.el.classList.toggle("is-valid", correcto);
  campo.el.classList.toggle("is-invalid", !correcto);

  if (contenedor) {
    const feedbackInvalido = contenedor.querySelector(".invalid-feedback");
    if (feedbackInvalido) {
      if (!mensajesBase.has(feedbackInvalido)) {
        mensajesBase.set(feedbackInvalido, feedbackInvalido.textContent.trim());
      }
      feedbackInvalido.textContent = !correcto && mensaje
        ? mensaje
        : mensajesBase.get(feedbackInvalido);
      feedbackInvalido.classList.toggle("d-block", !correcto);
    }
    contenedor.querySelector(".valid-feedback")?.classList.toggle("d-block", correcto);
  }
  return correcto;
}

function validarCampo(campo) {
  const correcto = campo.validar(campo.el.value);
  const mensaje = !correcto && typeof campo.mensajeInvalido === "function"
    ? campo.mensajeInvalido(campo.el.value)
    : null;
  return mostrarEstadoCampo(campo, correcto, mensaje);
}

// Validación progresiva: valida al salir y revalida mientras se corrige.
campos.forEach((campo) => {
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

// Revalidar ambos extremos cuando cambia cualquiera de las horas.
[elementos.horaInicio, elementos.horaFin].forEach((input) => {
  input.addEventListener("input", () => {
    const campoInicio = campos.find((campo) => campo.el === elementos.horaInicio);
    const campoFin = campos.find((campo) => campo.el === elementos.horaFin);
    if (elementos.horaInicio.classList.contains("is-valid") || elementos.horaInicio.classList.contains("is-invalid")) {
      validarCampo(campoInicio);
    }
    if (elementos.horaFin.classList.contains("is-valid") || elementos.horaFin.classList.contains("is-invalid")) {
      validarCampo(campoFin);
    }
  });
});

elementos.descripcion.addEventListener("input", () => {
  elementos.contadorDescripcion.textContent = elementos.descripcion.value.length;
});

// Imagen: extensión, tipo MIME y tamaño del archivo original.
function validarImagen() {
  const archivo = elementos.imagen.files[0];
  const contenedor = elementos.imagen.closest(".admin-field");
  const feedbackValido = contenedor.querySelector(".valid-feedback");
  const feedbackInvalido = contenedor.querySelector(".invalid-feedback");
  const mantieneImagen = idEnEdicion !== null && !archivo;
  const correcto = mantieneImagen || Boolean(
    archivo &&
    EXTENSION_IMAGEN.test(archivo.name) &&
    ["image/jpeg", "image/png", "image/webp"].includes(archivo.type) &&
    archivo.size <= TAMANO_MAXIMO_IMAGEN
  );

  feedbackInvalido.textContent = MENSAJE_IMAGEN;
  elementos.imagen.classList.toggle("is-valid", correcto);
  elementos.imagen.classList.toggle("is-invalid", !correcto);
  feedbackValido.classList.toggle("d-block", correcto);
  feedbackInvalido.classList.toggle("d-block", !correcto);
  return correcto;
}

function mostrarErrorImagen(mensaje) {
  const contenedor = elementos.imagen.closest(".admin-field");
  const feedbackValido = contenedor.querySelector(".valid-feedback");
  const feedbackInvalido = contenedor.querySelector(".invalid-feedback");

  elementos.imagen.classList.remove("is-valid");
  elementos.imagen.classList.add("is-invalid");
  feedbackValido.classList.remove("d-block");
  feedbackInvalido.textContent = mensaje;
  feedbackInvalido.classList.add("d-block");
}

function limpiarVistaPrevia() {
  if (urlImagenSeleccionada) {
    URL.revokeObjectURL(urlImagenSeleccionada);
    urlImagenSeleccionada = null;
  }
  elementos.vistaPrevia.removeAttribute("src");
  elementos.vistaPrevia.hidden = true;
  elementos.placeholderImagen.hidden = false;
}

function mostrarVistaPrevia(src) {
  if (!src) return;
  elementos.vistaPrevia.src = src;
  elementos.vistaPrevia.hidden = false;
  elementos.placeholderImagen.hidden = true;
}

elementos.imagen.addEventListener("change", async () => {
  const lecturaId = ++lecturaImagenId;
  limpiarVistaPrevia();
  const archivo = elementos.imagen.files[0];

  if (!archivo && idEnEdicion !== null) {
    mostrarVistaPrevia(imagenActual);
    validarImagen();
    return;
  }
  if (!validarImagen()) return;

  urlImagenSeleccionada = URL.createObjectURL(archivo);
  mostrarVistaPrevia(urlImagenSeleccionada);

  // La misma foto no puede repetirse en otra cancha: se compara el Base64 comprimido.
  try {
    const imagenBase64 = await obtenerImagenPreparada(archivo);
    if (lecturaId !== lecturaImagenId) return;
    if (imagenDuplicada(imagenBase64)) mostrarErrorImagen(MENSAJE_IMAGEN_DUPLICADA);
  } catch {
    if (lecturaId === lecturaImagenId) mostrarErrorImagen("No se pudo procesar la imagen. Prueba con otra.");
  }
});

// Construye el CanchaRequest. idUsuarioAdmin no se envía: el backend lo toma del token.
function capturarDatosCancha(fotoCancha) {
  return {
    nombreCancha: elementos.titulo.value.trim(),
    descripcion: elementos.descripcion.value.trim(),
    fotoCancha,
    categoria: elementos.categoria.value,
    precio: Number(elementos.precio.value),
    horaApertura: elementos.horaInicio.value,
    horaCierre: elementos.horaFin.value,
    cantidadJugadores: Number(elementos.capacidad.value),
    ubicacion: elementos.ubicacion.value.trim(),
    enlaceUbicacion: elementos.maps.value.trim(),
  };
}

function crearElemento(tag, clase, texto) {
  const elemento = document.createElement(tag);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

// Pinta una tarjeta por cancha. Todo texto del backend va por textContent o escaparHtml.
function mostrarCancha(cancha) {
  const tarjeta = crearElemento("article", "admin-court-card");

  if (cancha.fotoCancha) {
    const imagen = crearElemento("img", "admin-court-image");
    imagen.src = cancha.fotoCancha;
    imagen.alt = `Fotografía de ${cancha.nombreCancha}`;
    tarjeta.append(imagen);
  }

  const cuerpo = crearElemento("div", "admin-court-body");
  const encabezado = crearElemento("div", "admin-court-topline");
  const titulo = crearElemento("h3", "admin-court-title", cancha.nombreCancha);
  const categoria = crearElemento("span", "admin-category-tag", cancha.categoria);
  encabezado.append(titulo, categoria);

  const descripcion = crearElemento("p", "admin-court-description", cancha.descripcion ?? "");
  const datos = crearElemento("div", "admin-court-details");

  const capacidad = crearElemento("span", "admin-detail-item");
  capacidad.innerHTML = '<i class="bi bi-people"></i>';
  capacidad.append(document.createTextNode(` ${cancha.cantidadJugadores} jugadores`));

  const horario = crearElemento("span", "admin-detail-item");
  horario.innerHTML = '<i class="bi bi-clock"></i>';
  horario.append(document.createTextNode(` ${horaCorta(cancha.horaApertura)} – ${horaCorta(cancha.horaCierre)}`));
  datos.append(capacidad, horario);

  let ubicacion;
  if (cancha.enlaceUbicacion) {
    ubicacion = crearElemento("a", "admin-location-link");
    ubicacion.href = cancha.enlaceUbicacion;
    ubicacion.target = "_blank";
    ubicacion.rel = "noopener noreferrer";
  } else {
    ubicacion = crearElemento("span", "admin-location-link");
  }
  ubicacion.innerHTML = '<i class="bi bi-geo-alt me-1"></i>' + escaparHtml(cancha.ubicacion);

  const precio = crearElemento("span", "admin-detail-item");
  precio.innerHTML = '<i class="fa-solid fa-sack-dollar"></i>';
  precio.append(document.createTextNode(` Precio: ${formatearPrecio(cancha.precio)}`));

  const acciones = crearElemento("div", "admin-card-actions");
  const botonEditar = crearElemento("button", "btn btn-sm btn-outline-primary editar", "Editar");
  botonEditar.type = "button";
  botonEditar.dataset.id = cancha.idCancha;
  botonEditar.title = "Editar esta cancha";
  const botonEliminar = crearElemento("button", "btn btn-sm btn-outline-danger eliminar", "Eliminar");
  botonEliminar.type = "button";
  botonEliminar.dataset.id = cancha.idCancha;
  botonEliminar.title = "Eliminar esta cancha del catálogo";
  acciones.append(botonEditar, botonEliminar);

  cuerpo.append(encabezado, descripcion, datos, ubicacion, precio, acciones);
  tarjeta.append(cuerpo);
  elementos.lista.prepend(tarjeta);
}

function escaparHtml(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[caracter]);
}

function formatearPrecio(valor) {
  const numero = Number(valor);
  if (Number.isNaN(numero)) return valor;
  return numero.toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function actualizarCatalogoJson() {
  console.log("Catálogo de canchas (JSON):");
  console.log(JSON.stringify(canchas, null, 2));
}

function actualizarContador() {
  const cantidad = canchas.length;
  elementos.contadorCanchas.textContent = `${cantidad} ${cantidad === 1 ? "cancha" : "canchas"}`;
}

function repintarCanchas() {
  listaCanchas.innerHTML = "";
  if (canchas.length === 0 && elementos.estadoVacio) {
    listaCanchas.append(elementos.estadoVacio);
  }
  canchas.forEach(mostrarCancha);
  actualizarContador();
}

function mostrarErrorCarga(mensaje) {
  listaCanchas.innerHTML = "";
  elementos.contadorCanchas.textContent = "Sin conexión";
  const aviso = crearElemento("div", "admin-empty-state");
  aviso.append(
    crearElemento("h3", null, "No se pudieron cargar las canchas"),
    crearElemento("p", null, mensaje)
  );
  listaCanchas.append(aviso);
}

// Si el token venció, api.js ya cerró la sesión: solo queda avisar y mandar al login
function manejarSesionVencida(error) {
  if (error?.status !== 401) return false;
  Swal.fire({ icon: "info", title: "Sesión vencida", text: error.message })
    .then(() => (window.location.href = "login.html"));
  return true;
}

// Pinta en cada input los errores por campo que devuelve el backend
function aplicarErroresBackend(camposError) {
  let primero = null;
  Object.entries(camposError || {}).forEach(([nombre, mensaje]) => {
    const input = CAMPOS_BACKEND[nombre];
    if (!input) return;
    if (input === elementos.imagen) mostrarErrorImagen(mensaje);
    else mostrarEstadoCampo({ el: input }, false, mensaje);
    primero ??= input;
  });
  primero?.focus();
  return Boolean(primero);
}

async function cargarCanchas() {
  elementos.contadorCanchas.textContent = "Cargando…";
  try {
    const datos = await Api.pedir("/api/canchas");
    canchas = Array.isArray(datos) ? datos : [];
    repintarCanchas();
    actualizarCatalogoJson();
  } catch (error) {
    if (manejarSesionVencida(error)) return;
    mostrarErrorCarga(error.message);
  }
}

function limpiarValidaciones() {
  campos.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    const contenedor = el.closest(".admin-field");
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    const feedback = contenedor?.querySelector(".invalid-feedback");
    feedback?.classList.remove("d-block");
    if (feedback && mensajesBase.has(feedback)) feedback.textContent = mensajesBase.get(feedback);
  });
  elementos.imagen.classList.remove("is-valid", "is-invalid");
  const bloqueImagen = elementos.imagen.closest(".admin-field");
  bloqueImagen.querySelector(".valid-feedback")?.classList.remove("d-block");
  bloqueImagen.querySelector(".invalid-feedback")?.classList.remove("d-block");
  elementos.contadorDescripcion.textContent = "0";
}

async function eliminarCancha(evento) {
  const boton = evento.target.closest(".eliminar");
  if (!boton) return;

  const idCancha = Number(boton.dataset.id);
  const cancha = canchas.find((c) => c.idCancha === idCancha);

  const respuesta = await Swal.fire({
    title: "¿Eliminar esta cancha?",
    text: `Se eliminará «${cancha?.nombreCancha ?? "la cancha"}» del catálogo. Esta acción no se puede deshacer.`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#d33",
    cancelButtonColor: "#6c757d",
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
  });
  if (!respuesta.isConfirmed) return;

  boton.disabled = true;
  try {
    await Api.pedir(`/api/canchas/${idCancha}`, { metodo: "DELETE" });
    if (idCancha === idEnEdicion) {
      form.reset();
      limpiarTodo();
    }
    await cargarCanchas();
    Swal.fire({ icon: "success", title: "Cancha eliminada", timer: 1500, showConfirmButton: false });
  } catch (error) {
    boton.disabled = false;
    if (manejarSesionVencida(error)) return;
    // 409: la cancha tiene reservas (llave foránea); el mensaje del backend es genérico
    const mensaje = error.status === 409
      ? "No se puede eliminar: la cancha tiene reservas asociadas."
      : error.message;
    Swal.fire({ icon: "error", title: "No se pudo eliminar", text: mensaje });
  }
}

// Cuenta como "con datos" solo lo que difiere de los valores por defecto del formulario
function formularioTieneDatos() {
  return campos.some(({ el }) => el.value.trim() !== "" && el.value !== el.defaultValue) ||
    elementos.imagen.files.length > 0;
}

// Sirve para editar (CanchaResponse) y para restaurar el borrador (CanchaRequest)
function rellenarFormulario(cancha) {
  elementos.titulo.value = cancha.nombreCancha ?? "";
  elementos.descripcion.value = cancha.descripcion ?? "";
  elementos.categoria.value = cancha.categoria ?? "";
  if (cancha.horaApertura) elementos.horaInicio.value = horaCorta(cancha.horaApertura);
  if (cancha.horaCierre) elementos.horaFin.value = horaCorta(cancha.horaCierre);
  elementos.capacidad.value = cancha.cantidadJugadores ? String(cancha.cantidadJugadores) : "";
  elementos.ubicacion.value = cancha.ubicacion ?? "";
  elementos.precio.value = cancha.precio ? String(Math.round(Number(cancha.precio))) : "";
  elementos.maps.value = cancha.enlaceUbicacion ?? "";
  elementos.contadorDescripcion.textContent = elementos.descripcion.value.length;
}

function guardarBorrador() {
  if (idEnEdicion !== null) return; // al editar no se toca el borrador
  localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(capturarDatosCancha(null)));
}

// Ignora borradores con el formato anterior (titulo, disponibilidad, servicios...)
function restaurarBorrador() {
  try {
    const borrador = JSON.parse(localStorage.getItem(CLAVE_BORRADOR));
    if (borrador && typeof borrador.nombreCancha === "string") {
      rellenarFormulario(borrador);
    } else {
      localStorage.removeItem(CLAVE_BORRADOR);
    }
  } catch {
    localStorage.removeItem(CLAVE_BORRADOR);
  }
}

async function editarCancha(evento) {
  const boton = evento.target.closest(".editar");
  if (!boton) return;

  const id = Number(boton.dataset.id);
  const cancha = canchas.find((c) => c.idCancha === id);
  if (!cancha) return;

  if (idEnEdicion !== null || formularioTieneDatos()) {
    const respuesta = await Swal.fire({
      title: "¿Editar esta cancha?",
      text: "Se descartará lo que llevas escrito en el formulario.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Sí, editar",
      cancelButtonText: "Cancelar",
    });
    if (!respuesta.isConfirmed) return;
  }

  localStorage.removeItem(CLAVE_BORRADOR);
  limpiarVistaPrevia();
  limpiarValidaciones();
  elementos.imagen.value = "";
  imagenPreparada = null;

  idEnEdicion = id;
  imagenActual = cancha.fotoCancha ?? null;
  rellenarFormulario(cancha);
  mostrarVistaPrevia(imagenActual);

  botonSubmit.innerHTML = CONTENIDO_EDITAR;
  form.scrollIntoView({ behavior: "smooth" });
  elementos.titulo.focus();
}

function salirDeEdicion() {
  idEnEdicion = null;
  imagenActual = null;
  botonSubmit.innerHTML = contenidoSubmit;
}

// Todo lo que debe pasar después de form.reset()
function limpiarTodo() {
  limpiarVistaPrevia();
  limpiarValidaciones();
  salirDeEdicion();
  imagenPreparada = null;
  localStorage.removeItem(CLAVE_BORRADOR);
}

function ponerBotonOcupado(ocupado, texto = "") {
  botonSubmit.disabled = ocupado;
  botonSubmit.innerHTML = ocupado
    ? `<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>${texto}`
    : (idEnEdicion !== null ? CONTENIDO_EDITAR : contenidoSubmit);
}

// POST al crear, PUT al editar; después se recarga la lista desde el backend
async function guardarDesdeFormulario(fotoCancha) {
  const datos = capturarDatosCancha(fotoCancha);
  const editando = idEnEdicion !== null;

  ponerBotonOcupado(true, editando ? "Guardando cambios..." : "Agregando cancha...");
  try {
    if (editando) {
      await Api.pedir(`/api/canchas/${idEnEdicion}`, { metodo: "PUT", cuerpo: datos });
    } else {
      await Api.pedir("/api/canchas", { metodo: "POST", cuerpo: datos });
    }

    form.reset();
    limpiarTodo();
    await cargarCanchas();

    Swal.fire({
      icon: "success",
      title: editando ? "Cancha actualizada" : "Cancha agregada al catálogo",
      timer: 1600,
      showConfirmButton: false,
    });
  } catch (error) {
    if (manejarSesionVencida(error)) return;
    // Si el backend señaló campos concretos se pintan; si no, se avisa en general
    if (!aplicarErroresBackend(error.campos)) {
      Swal.fire({ icon: "error", title: "No se pudo guardar la cancha", text: error.message });
    }
  } finally {
    ponerBotonOcupado(false);
  }
}

form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (botonSubmit.disabled) return; // evita doble envío

  const camposValidos = campos.map(validarCampo).every(Boolean);
  const imagenValida = validarImagen();

  if (!camposValidos || !imagenValida) {
    form.querySelector(".is-invalid")?.focus();
    return;
  }

  const archivo = elementos.imagen.files[0];
  let foto = imagenActual; // al editar sin cambiar la foto se conserva la actual

  if (archivo) {
    try {
      foto = await obtenerImagenPreparada(archivo);
    } catch {
      mostrarErrorImagen("No se pudo procesar la imagen. Prueba con otra.");
      elementos.imagen.focus();
      return;
    }
    if (imagenDuplicada(foto)) {
      mostrarErrorImagen(MENSAJE_IMAGEN_DUPLICADA);
      elementos.imagen.focus();
      return;
    }
  }

  await guardarDesdeFormulario(foto);
});

form.addEventListener("reset", () => {
  window.setTimeout(limpiarTodo, 0);
});

listaCanchas.addEventListener("click", eliminarCancha);
listaCanchas.addEventListener("click", editarCancha);

form.addEventListener("input", guardarBorrador);
form.addEventListener("change", guardarBorrador);

document.addEventListener("DOMContentLoaded", () => {
  cargarCanchas();
  restaurarBorrador();
});