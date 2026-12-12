// ============================================================
// PARCHEGOL - Administración del catálogo de canchas
// ============================================================

// Requiere config.js, sesion.js, api.js y auth.js cargados antes (scripts normales, sin import).

const form = document.getElementById("formCancha");
const listaCanchas = document.getElementById("listaCanchas");

const botonSubmit = form.querySelector('button[type="submit"], button:not([type])');
const textoSubmit = botonSubmit.textContent;


let idEnEdicion = null;   // null = creando, con valor = editando esa cancha
let imagenActual = null;  // imagen Base64 de la cancha que se edita

// Configuración del horario: cambia estos valores para ajustar
// el rango permitido de apertura y cierre.
const RANGO_HORARIO = {
  minimo: "09:00",
  maximo: "20:00",
};

const TAMANO_MAXIMO_IMAGEN = 5 * 1024 * 1024; // 5 MB
const EXTENSION_IMAGEN = /\.(jpe?g|png|webp)$/i;

// Expresiones regulares para validar los campos del formulario.
const regex = {
  titulo: /^[\p{L}\p{N}][\p{L}\p{N}\s.'’()\-]{2,49}$/u,
  descripcion: /^[\s\S]{20,300}$/,
  categoria: /^(Fútbol 5|Fútbol 7|Microfútbol)$/,
  hora: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
  capacidad: /^(?:[2-9]|[1-9]\d|100)$/,
  ubicacion: /^[\p{L}\p{N}][\p{L}\p{N}\s.,#°º\-/]{3,99}$/u,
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
  maps: document.getElementById("enlaceMaps"),
  precio: document.getElementById("precio"),
  lista: document.getElementById("listaCanchas"),
  estadoVacio: document.getElementById("estadoVacio"),
  contadorCanchas: document.getElementById("contadorCanchas"),
  contadorDescripcion: document.getElementById("contadorDescripcion"),
};

// Sincroniza los límites del selector horario con la configuración superior.
[elementos.horaInicio, elementos.horaFin].forEach((input) => {
  input.min = RANGO_HORARIO.minimo;
  input.max = RANGO_HORARIO.maximo;
});

// Lista en memoria: aquí se almacenan los registros capturados.
let canchas = [];
const vistasPrevias = new Map();
let urlImagenSeleccionada = null;
let siguienteId = 1;

const campos = [
  { el: elementos.titulo, validar: (valor) => regex.titulo.test(valor.trim()) },
  { el: elementos.descripcion, validar: (valor) => regex.descripcion.test(valor.trim()) },
  { el: elementos.categoria, validar: (valor) => regex.categoria.test(valor) },
  {
    el: elementos.horaInicio,
    validar: (valor) => esHoraValida(valor) && valor >= RANGO_HORARIO.minimo && valor < elementos.horaFin.value,
  },
  {
    el: elementos.horaFin,
    validar: (valor) => esHoraValida(valor) && valor <= RANGO_HORARIO.maximo && valor > elementos.horaInicio.value,
  },
  { el: elementos.capacidad, validar: (valor) => regex.capacidad.test(valor.trim()) },
  { el: elementos.ubicacion, validar: (valor) => regex.ubicacion.test(valor.trim()) },
  { el: elementos.maps, validar: (valor) => regex.maps.test(valor.trim()) },
  {
    el: elementos.precio,
    validar: (valor) => Number.isInteger(Number(valor)) && Number(valor) >= 1000 && Number(valor) <= 300000,
  },
];

function esHoraValida(valor) {
  return regex.hora.test(valor) && valor >= RANGO_HORARIO.minimo && valor <= RANGO_HORARIO.maximo;
}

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

// Contador de caracteres de la descripción.
elementos.descripcion.addEventListener("input", () => {
  elementos.contadorDescripcion.textContent = elementos.descripcion.value.length;
});

// Imagen: extensión, tipo MIME y tamaño. La URL temporal solo se usa
// para mostrar la vista previa dentro de esta sesión del navegador.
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

  elementos.imagen.classList.toggle("is-valid", correcto);
  elementos.imagen.classList.toggle("is-invalid", !correcto);
  feedbackValido.classList.toggle("d-block", correcto);
  feedbackInvalido.classList.toggle("d-block", !correcto);
  return correcto;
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

elementos.imagen.addEventListener("change", () => {
  limpiarVistaPrevia();
  const archivo = elementos.imagen.files[0];
    if (!archivo && idEnEdicion !== null) {
    elementos.vistaPrevia.src = imagenActual;
    elementos.vistaPrevia.hidden = false;
    elementos.placeholderImagen.hidden = true;
    validarImagen();
    return;
  }
  if (!validarImagen()) return;

  urlImagenSeleccionada = URL.createObjectURL(archivo);
  elementos.vistaPrevia.src = urlImagenSeleccionada;
  elementos.vistaPrevia.hidden = false;
  elementos.placeholderImagen.hidden = true;
});

function obtenerServiciosSeleccionados() {
  return {
    incluyeHidratacion: document.getElementById("hidratacion").checked,
    incluyePetos: document.getElementById("petos").checked,
    incluyeBalones: document.getElementById("balones").checked,
  };
}

// El backend manda "idCancha"; este archivo usa "id"
function normalizarCancha(cancha) {
  return { ...cancha, id: cancha.id ?? cancha.idCancha };
}

// Captura los valores del formulario y construye el objeto CanchaRequest para el backend.
function capturarDatosCancha(imagenBase64, id = Date.now()) {
  return {
    id,
    fotoCancha: imagenBase64,
    nombreCancha: elementos.titulo.value.trim(),
    descripcion: elementos.descripcion.value.trim(),

    categoria: elementos.categoria.value,
    precio: Number(elementos.precio.value),
    horaApertura: elementos.horaInicio.value,
    horaCierre: elementos.horaFin.value,
    cantidadJugadores: Number(elementos.capacidad.value),
    ubicacion: elementos.ubicacion.value.trim(),
    enlaceUbicacion: elementos.maps.value.trim(),
    ...obtenerServiciosSeleccionados(),
  };
}



function crearElemento(tag, clase, texto) {
  const elemento = document.createElement(tag);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

// Pinta una tarjeta del catálogo para cada cancha agregada (datos del backend).
function mostrarCancha(cancha) {
  elementos.estadoVacio?.remove();

  const tarjeta = crearElemento("article", "admin-court-card");
  const imagen = crearElemento("img", "admin-court-image");
  imagen.src = vistasPrevias.get(cancha.id) || cancha.fotoCancha || "";
  imagen.alt = `Fotografía de ${cancha.nombreCancha}`;

  const cuerpo = crearElemento("div", "admin-court-body");
  const encabezado = crearElemento("div", "admin-court-topline");
  const titulo = crearElemento("h3", "admin-court-title", cancha.nombreCancha);
  const categoria = crearElemento("span", "admin-category-tag", cancha.categoria);
  encabezado.append(titulo, categoria);

  const descripcion = crearElemento("p", "admin-court-description", cancha.descripcion);
  const datos = crearElemento("div", "admin-court-details");

  const capacidad = crearElemento("span", "admin-detail-item");
  capacidad.innerHTML = '<i class="bi bi-people"></i>';
  capacidad.append(document.createTextNode(` ${cancha.cantidadJugadores} jugadores`));

  const horario = crearElemento("span", "admin-detail-item");
  horario.innerHTML = '<i class="bi bi-clock"></i>';
  horario.append(document.createTextNode(` ${String(cancha.horaApertura).slice(0, 5)} – ${String(cancha.horaCierre).slice(0, 5)}`));

  const precio = crearElemento("span", "admin-detail-item");
  precio.innerHTML = '<i class="bi bi-cash"></i>';
  precio.append(document.createTextNode(` $ ${Number(cancha.precio || 0).toLocaleString("es-CO")} / hora`));

  datos.append(capacidad, horario, precio);

  const servicios = [
    cancha.incluyeHidratacion && "Hidratación",
    cancha.incluyePetos && "Petos",
    cancha.incluyeBalones && "Balones",
  ].filter(Boolean).join(", ");
  if (servicios) {
    datos.append(crearElemento("span", "admin-detail-item", `Incluye: ${servicios}`));
  }

  const ubicacion = crearElemento("a", "admin-location-link", cancha.ubicacion);
  ubicacion.href = cancha.enlaceUbicacion;
  ubicacion.target = "_blank";
  ubicacion.rel = "noopener noreferrer";
  ubicacion.innerHTML = '<i class="bi bi-geo-alt me-1"></i>' + escaparHtml(cancha.ubicacion);


  const acciones = crearElemento("div", "admin-card-actions");
  const botonEditar = crearElemento("button", "btn btn-sm btn-outline-primary editar", "Editar");
  botonEditar.type = "button";
  botonEditar.dataset.id = cancha.id;
  botonEditar.title = "Editar una cancha";
  const botonEliminar = crearElemento("button", "btn btn-sm btn-outline-danger", "Eliminar");
  botonEliminar.classList.add("eliminar");
  botonEliminar.dataset.index = cancha.id;
  botonEliminar.type = "button";
  botonEliminar.title = "Eliminar una entrada del catalogo";
  acciones.append(botonEditar, botonEliminar);

  cuerpo.append(encabezado, descripcion, datos, ubicacion, acciones);
  tarjeta.append(imagen, cuerpo);
  elementos.lista.prepend(tarjeta);
}

// Escapa el texto antes de insertarlo dentro del enlace de ubicación.
function escaparHtml(texto) {
  return texto.replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[caracter]);
}

function actualizarCatalogoJson() {
  console.log("Catálogo de canchas (JSON):");
  console.log(JSON.stringify(canchas, null, 2));
}

function actualizarContador() {
  const cantidad = canchas.length;
  elementos.contadorCanchas.textContent = `${cantidad} ${cantidad === 1 ? "cancha" : "canchas"}`;
}

function limpiarValidaciones() {
  campos.forEach(({ el }) => {
    el.classList.remove("is-valid", "is-invalid");
    const contenedor = el.closest(".admin-field");
    contenedor?.querySelector(".valid-feedback")?.classList.remove("d-block");
    contenedor?.querySelector(".invalid-feedback")?.classList.remove("d-block");
  });
  elementos.imagen.classList.remove("is-valid", "is-invalid");
  const bloqueImagen = elementos.imagen.closest(".admin-field");
  bloqueImagen.querySelector(".valid-feedback")?.classList.remove("d-block");
  bloqueImagen.querySelector(".invalid-feedback")?.classList.remove("d-block");
  elementos.contadorDescripcion.textContent = "0";
}

async function eliminarCancha(evento) {
  if (!evento.target.classList.contains("eliminar")) {
    return;
  }

  const idCancha = Number(evento.target.dataset.index);
  if (idCancha === idEnEdicion) form.reset();

  const confirmado = await Swal.fire({
    title: "¿Eliminar cancha?",
    text: "Esta acción no se puede deshacer.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#3085d6",
    cancelButtonColor: "#d33",
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
  });

  if (!confirmado.isConfirmed) return;

  try {
    await Api.pedir(`/api/canchas/${idCancha}`, { metodo: 'DELETE' });
    const posicion = canchas.findIndex(c => c.id === idCancha);
    if (posicion !== -1) canchas.splice(posicion, 1);
    const encontrarCancha = evento.target.closest(".admin-court-card");
    if (encontrarCancha) encontrarCancha.remove();
    actualizarContador();
    Swal.fire({ title: "Eliminado", text: "La cancha se eliminó correctamente.", icon: "success" });
  } catch (error) {
    console.error('Error eliminando cancha:', error);
    Swal.fire({ icon: 'error', title: 'Error', text: 'No se pudo eliminar la cancha.' });
  }
}
  

   




function formularioTieneDatos() {
  return campos.some(({ el }) => el.value.trim() !== "") ||
    elementos.imagen.files.length > 0 ||
    Object.values(obtenerServiciosSeleccionados()).some(Boolean);
}

// Sirve para editar (misma forma de objeto CanchaResponse del backend).
function rellenarFormulario(cancha) {
  elementos.titulo.value = cancha.nombreCancha;
  elementos.descripcion.value = cancha.descripcion;
  elementos.categoria.value = cancha.categoria;
  elementos.horaInicio.value = String(cancha.horaApertura).slice(0, 5);
  elementos.horaFin.value = String(cancha.horaCierre).slice(0, 5);
  elementos.capacidad.value = cancha.cantidadJugadores || "";
  elementos.ubicacion.value = cancha.ubicacion;
  elementos.maps.value = cancha.enlaceUbicacion;
  elementos.precio.value = cancha.precio != null ? Number(cancha.precio) : "";
  elementos.contadorDescripcion.textContent = cancha.descripcion.length;
  document.getElementById("hidratacion").checked = Boolean(cancha.incluyeHidratacion);
  document.getElementById("petos").checked = Boolean(cancha.incluyePetos);
  document.getElementById("balones").checked = Boolean(cancha.incluyeBalones);


}

function guardarBorrador() {
  // El borrador ya no se guarda en localStorage; los datos se envían directamente al backend al enviar el formulario.
}

function restaurarBorrador() {
  // El borrador ya no se restaura desde localStorage.
}

function repintarCanchas() {
  listaCanchas.innerHTML = "";
  canchas.forEach(mostrarCancha);
  actualizarContador();
}

async function editarCancha(evento) {
  if (!evento.target.classList.contains("editar")) return;

  const id = Number(evento.target.dataset.id);
  const cancha = canchas.find((c) => c.id === id);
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


  limpiarVistaPrevia();
  limpiarValidaciones();
  elementos.imagen.value = "";

  idEnEdicion = id;
  imagenActual = cancha.fotoCancha;
  rellenarFormulario(cancha);

  elementos.vistaPrevia.src = cancha.fotoCancha;
  elementos.vistaPrevia.hidden = false;
  elementos.placeholderImagen.hidden = true;

  botonSubmit.textContent = "Guardar cambios";
  form.scrollIntoView({ behavior: "smooth" });
  elementos.titulo.focus();
}
function salirDeEdicion() {
  idEnEdicion = null;
  imagenActual = null;
  botonSubmit.textContent = textoSubmit;
}

// Todo lo que debe pasar después de form.reset()
function limpiarTodo() {
  limpiarVistaPrevia();
  limpiarValidaciones();
  salirDeEdicion();

}

async function guardarDesdeFormulario(imagenBase64) {
  const datos = capturarDatosCancha(imagenBase64);
  try {
    if (idEnEdicion === null) {
      const nueva = normalizarCancha(await Api.pedir('/api/canchas', { metodo: 'POST', cuerpo: datos }));
      canchas.push(nueva);
      vistasPrevias.set(nueva.id, nueva.fotoCancha);
      mostrarCancha(nueva);
    } else {
      await Api.pedir(`/api/canchas/${idEnEdicion}`, { metodo: 'PUT', cuerpo: datos });
      const posicion = canchas.findIndex((c) => c.id === idEnEdicion);
      if (posicion === -1) return;
      const actualizada = normalizarCancha(await Api.pedir(`/api/canchas/${idEnEdicion}`, { metodo: 'GET' }));
      canchas[posicion] = actualizada;
      vistasPrevias.set(idEnEdicion, actualizada.fotoCancha);
      repintarCanchas();
    }
  } catch (error) {
    console.error('Error guardando cancha:', error);
    Swal.fire({ icon: 'error', title: 'No se pudo guardar la cancha', text: error.message });
    return;
  }

  actualizarContador();
  actualizarCatalogoJson();
  urlImagenSeleccionada = null;
  form.reset();
  limpiarTodo();
}
form.addEventListener("submit", async (evento) => {
  // Evitamos que la página se recargue por defecto al enviar el formulario
  evento.preventDefault();

  // Ejecutamos las validaciones habituales de texto e imagen
  const camposValidos = campos.map(validarCampo).every(Boolean);
  const imagenValida = validarImagen();

  // Si algo falla, detenemos el proceso y enfocamos el primer error
  if (!camposValidos || !imagenValida) {
    form.querySelector(".is-invalid")?.focus();
    return;
  }

  // Con esto obtenemos el archivo de imagen que selecciono el usuario en el input
  const archivo = elementos.imagen.files[0];

    if (archivo) {
    const lector = new FileReader();
    lector.onload = async (e) => { await guardarDesdeFormulario(e.target.result); };
    lector.readAsDataURL(archivo);
  } else {
    await guardarDesdeFormulario(imagenActual); // solo pasa al editar sin cambiar la foto
  }
});


// Función para cargar las canchas del backend al abrir la página
async function cargarCanchasDesdeAPI() {
  try {
    const canchasGuardadas = (await Api.pedir('/api/canchas')).map(normalizarCancha);
    canchas.push(...canchasGuardadas);
    canchasGuardadas.forEach(cancha => {
      vistasPrevias.set(cancha.id, cancha.fotoCancha);
      mostrarCancha(cancha);
    });
    actualizarContador();
  } catch (error) {
    console.error('Error cargando canchas:', error);
  }
}

form.addEventListener("reset", () => {
  window.setTimeout(limpiarTodo, 0);
});

listaCanchas.addEventListener("click", eliminarCancha);
listaCanchas.addEventListener("click", editarCancha);

document.addEventListener("DOMContentLoaded", async () => {
  await cargarCanchasDesdeAPI();
});