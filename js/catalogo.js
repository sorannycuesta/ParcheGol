/* catalogo.js - Catálogo público de canchas (index.html)
   Lee las canchas de GET /api/canchas (ruta pública, no necesita token).
   Requiere config.js, sesion.js y api.js cargados antes. */

const contenedorCatalogo = document.getElementById("contenedorCatalogo");
const estadoVacio = document.getElementById("estadoVacioCatalogo");
const contadorCatalogo = document.getElementById("contadorCatalogo");

// Escapa texto antes de insertarlo en HTML: los datos vienen de la base de datos
function escaparHtml(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[caracter]);
}

// Solo se aceptan enlaces http(s) e imágenes http(s) o data:image (evita "javascript:")
function urlSegura(url, { permitirDataImagen = false } = {}) {
  const valor = String(url ?? "").trim();
  if (/^https?:\/\//i.test(valor)) return valor;
  if (permitirDataImagen && /^data:image\//i.test(valor)) return valor;
  return "";
}

// El backend devuelve las horas como "HH:mm:ss"
function horaCorta(hora) {
  return String(hora ?? "").slice(0, 5);
}

function formatearPrecio(valor) {
  const numero = Number(valor);
  if (Number.isNaN(numero)) return "";
  return numero.toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function actualizarContador(texto) {
  if (contadorCatalogo) contadorCatalogo.textContent = texto;
}

// Llena el <select id="cancha"> de Reserva rápida.
// El envío del formulario lo maneja main.js (redirige a reserva.html?cancha=&fecha=&hora=).
function cargarSelectReservaRapida(canchas) {
  const selectRapida = document.getElementById("cancha");
  if (!selectRapida) return;

  selectRapida.innerHTML = '<option value="" selected disabled>Selecciona una cancha</option>';
  canchas.forEach((cancha) => {
    const opcion = document.createElement("option");
    opcion.value = cancha.idCancha;
    opcion.textContent = cancha.nombreCancha;
    selectRapida.appendChild(opcion);
  });
}

// Arma la tarjeta de una cancha (CanchaResponse)
function crearTarjetaCancha(cancha) {
  const col = document.createElement("div");
  col.className = "col-md-6 col-lg-4";

  const foto = urlSegura(cancha.fotoCancha, { permitirDataImagen: true });
  const mapa = urlSegura(cancha.enlaceUbicacion);
  const nombre = escaparHtml(cancha.nombreCancha);
  const precio = formatearPrecio(cancha.precio);

  const imagenHTML = foto
    ? `<img src="${escaparHtml(foto)}" class="card-img-top" alt="Fotografía de ${nombre}" style="height: 180px; object-fit: cover;">`
    : `<div class="card-img-top d-flex align-items-center justify-content-center bg-secondary bg-opacity-25" style="height: 180px;">
         <i class="bi bi-dribbble display-4 text-secondary"></i>
       </div>`;

  col.innerHTML = `
    <div class="card text-white border border-secondary h-100 shadow-sm bg-dark">
      <div class="position-relative">
        ${imagenHTML}
        <span class="badge bg-dark position-absolute top-0 start-0 m-2">${escaparHtml(cancha.categoria)}</span>
        ${precio ? `<span class="badge bg-success position-absolute top-0 end-0 m-2">${escaparHtml(precio)} / hora</span>` : ""}
      </div>
      <div class="card-body d-flex flex-column justify-content-between">
        <div>
          <h5 class="card-title fw-bold">${nombre}</h5>
          ${cancha.descripcion ? `<p class="small text-white mb-2">⚽ ${escaparHtml(cancha.descripcion)}</p>` : ""}
          <p class="small text-white mb-1"><i class="bi bi-clock me-1"></i> Horario: ${escaparHtml(horaCorta(cancha.horaApertura))} - ${escaparHtml(horaCorta(cancha.horaCierre))}</p>
          <p class="small text-white mb-1"><i class="bi bi-people me-1"></i> ${escaparHtml(cancha.cantidadJugadores)} jugadores</p>
          <p class="small text-white mb-3"><i class="bi bi-geo-alt me-1"></i> ${escaparHtml(cancha.ubicacion)}</p>
        </div>
        <div class="d-flex justify-content-between align-items-center border-top border-secondary pt-3 mt-auto">
          <div>
            ${mapa ? `<a href="${escaparHtml(mapa)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-light btn-sm">
              <i class="bi bi-geo-alt"></i> Ver mapa
            </a>` : ""}
          </div>
          <!-- Lleva la cancha seleccionada a reserva.html por parámetro en la URL -->
          <a href="reserva.html?cancha=${encodeURIComponent(cancha.idCancha)}" class="btn btn-info fw-semibold px-4 text-dark btn-reservar-cancha">
            Reservar
          </a>
        </div>
      </div>
    </div>
  `;
  return col;
}

function mostrarCargando() {
  actualizarContador("⏳ Cargando canchas…");
  if (estadoVacio) estadoVacio.style.display = "none";
  contenedorCatalogo.innerHTML = `
    <div class="col-12 text-center py-5">
      <div class="spinner-border text-info" role="status"></div>
      <p class="text-secondary mt-3 mb-0">Cargando canchas…</p>
    </div>
  `;
}

function mostrarErrorCarga(mensaje) {
  actualizarContador("⚠️ Sin conexión");
  if (estadoVacio) estadoVacio.style.display = "none";
  contenedorCatalogo.innerHTML = `
    <div class="col-12 text-center py-5 pg-empty-state">
      <i class="bi bi-wifi-off display-1 text-secondary"></i>
      <h3 class="text-white mt-3">No pudimos cargar las canchas</h3>
      <p class="text-secondary">${escaparHtml(mensaje)}</p>
      <button type="button" class="btn btn-outline-info btn-sm" id="reintentarCatalogo">Reintentar</button>
    </div>
  `;
  document.getElementById("reintentarCatalogo")?.addEventListener("click", cargarCatalogoPublico);
}

async function cargarCatalogoPublico() {
  mostrarCargando();

  let canchas;
  try {
    const datos = await Api.pedir("/api/canchas", { conToken: false });
    canchas = Array.isArray(datos) ? datos : [];
  } catch (error) {
    mostrarErrorCarga(error.message);
    return;
  }

  cargarSelectReservaRapida(canchas);
  actualizarContador(`🟢 ${canchas.length} ${canchas.length === 1 ? "cancha" : "canchas"} disponibles`);

  contenedorCatalogo.innerHTML = "";
  if (canchas.length === 0) {
    if (estadoVacio) estadoVacio.style.display = "block";
    return;
  }

  if (estadoVacio) estadoVacio.style.display = "none";
  canchas.forEach((cancha) => contenedorCatalogo.appendChild(crearTarjetaCancha(cancha)));
}

document.addEventListener("DOMContentLoaded", cargarCatalogoPublico);
