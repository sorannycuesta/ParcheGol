const CLAVE_CANCHA = "canchasParcheGol";
// L Clave temporal en localStorage para pasar los datos de la cancha (y fecha/hora de reserva rápida) a reserva.html
const CLAVE_PRESELECCION = "preseleccionReservaParcheGol";
const contenedorCatalogo = document.getElementById("contenedorCatalogo");
const estadoVacio = document.getElementById("estadoVacioCatalogo");
const contadorCatalogo = document.getElementById("contadorCatalogo");

// Obtiene nombre y teléfono del usuario autenticado cruzando sesionParcheGol con usuariosParcheGol
function obtenerDatosUsuarioAutenticado() {
  try {
    const sesion = JSON.parse(localStorage.getItem("sesionParcheGol") || "null");
    if (!sesion || typeof sesion !== "object") return {};

    const usuarios = JSON.parse(localStorage.getItem("usuariosParcheGol") || "[]");
    const registroUsuario = Array.isArray(usuarios)
      ? usuarios.find(
          (u) =>
            (sesion.id && String(u.id) === String(sesion.id)) ||
            (sesion.email &&
              String(u.email || "").trim().toLowerCase() ===
                String(sesion.email).trim().toLowerCase()) ||
            (sesion.nombre &&
              String(u.nombre || "").trim().toLowerCase() ===
                String(sesion.nombre).trim().toLowerCase())
        )
      : null;

    return {
      nombreUsuario: String(
        sesion.nombre || registroUsuario?.nombre || sesion.nombreUsuario || ""
      ).trim(),
      telefono: String(
        sesion.telefono || registroUsuario?.telefono || registroUsuario?.celular || ""
      ).trim(),
    };
  } catch {
    return {};
  }
}

// L Construye y guarda en localStorage la información completa de la cancha seleccionada y datos del usuario
function guardarPreseleccion(cancha, extra = {}) {
  // Normaliza el horario desde disponibilidad o desde cancha.horario
  const horario = cancha.disponibilidad
    ? `${cancha.disponibilidad.horaInicio} - ${cancha.disponibilidad.horaFin}`
    : cancha.horario || "";
  const datosUsuario = obtenerDatosUsuarioAutenticado();

  localStorage.setItem(CLAVE_PRESELECCION, JSON.stringify({
    canchaId: cancha.id,
    canchaTitulo: cancha.titulo,
    canchaCategoria: cancha.categoria,
    canchaDescripcion: cancha.descripcion || "",
    canchaHorario: horario,
    canchaServicios: cancha.servicios || {},
    canchaPrecio: cancha.precio || 0,
    canchaImagen: cancha.imagen || "",
    // L Incluye nombreUsuario y telefono del usuario autenticado si existe sesión
    ...datosUsuario,
    // L Incorpora fecha y horaInicio cuando la selección viene desde Reserva rápida
    ...extra,
  }));
}

// L Puebla el <select id="cancha"> de Reserva rápida con el catálogo y maneja su envío a reserva.html
function cargarSelectReservaRapida(canchasGuardadas) {
  const selectRapida = document.getElementById("cancha");
  const formRapida = selectRapida?.closest("form");
  const fechaRapida = document.getElementById("fecha");
  const horaRapida = document.getElementById("hora");
  if (!selectRapida) return;

  // Limpia opciones estáticas o anteriores y deja solo el placeholder inicial
  selectRapida.innerHTML = '<option value="" selected disabled>Selecciona una cancha</option>';
  canchasGuardadas.forEach((cancha) => {
    const opt = document.createElement("option");
    opt.value = cancha.id;
    opt.textContent = cancha.titulo;
    selectRapida.appendChild(opt);
  });

  // Evita registrar el evento submit más de una vez en el formulario de reserva rápida
  if (formRapida && !formRapida.dataset.bound) {
    formRapida.dataset.bound = "1";
    formRapida.addEventListener("submit", (e) => {
      e.preventDefault();
      const canchaObj = canchasGuardadas.find((c) => String(c.id) === String(selectRapida.value));
      if (!canchaObj) return;
      const fecha = fechaRapida?.value || "";
      const hora = horaRapida?.value || "";
      // Guarda cancha + fecha + hora + datos de usuario y redirige a reserva.html con esos parámetros en la URL
      guardarPreseleccion(canchaObj, { fecha, horaInicio: hora });
      window.location.href = `reserva.html?cancha=${encodeURIComponent(canchaObj.id)}&fecha=${encodeURIComponent(fecha)}&hora=${encodeURIComponent(hora)}`;
    });
  }
}

function cargarCatalogoPublico() {
  // Con esto se lee el localStorage con JSON.parse (si no hay nada, devuelve array vacío)
  const canchasGuardadas = JSON.parse(localStorage.getItem(CLAVE_CANCHA)) || [];
  // L Sincroniza el selector de Reserva rápida con las canchas del catálogo
  cargarSelectReservaRapida(canchasGuardadas);

  // Actualizamos el badge del contador superior para la cantidad de la canchas
  if (contadorCatalogo) {
    contadorCatalogo.textContent = `🟢 ${canchasGuardadas.length} ${canchasGuardadas.length === 1 ? "cancha" : "canchas"} disponibles`;
  }

  // Validamos si está vacío
  if (canchasGuardadas.length === 0) {
    contenedorCatalogo.innerHTML = "";
    if (estadoVacio) estadoVacio.style.display = "block";
    return;
  }

  if (estadoVacio) estadoVacio.style.display = "none";
  contenedorCatalogo.innerHTML = "";

  // Recorremos cada cancha registrada y armamos su card
  canchasGuardadas.forEach((cancha) => {
    const col = document.createElement("div");
    col.className = "col-md-6 col-lg-4";

    // Convertimos los servicios booleanos de objeto a una lista de badges
    const serviciosHTML = Object.entries(cancha.servicios || {})
      .filter(([, incluido]) => incluido)
      .map(([servicio]) => {
        const nombresServicios = {
          hidratacion: "Hidratación",
          petos: "Petos incluidos",
          balones: "Balones"
        };
        return `<span class="badge bg-info bg-opacity-25 text-info border border-info small">✓ ${nombresServicios[servicio] || servicio}</span>`;
      }).join(" ");

    col.innerHTML = `
      <div class="card text-white border border-secondary h-100 shadow-sm bg-dark">
        <div class="position-relative">
          <img src="${cancha.imagen}" class="card-img-top" alt="Fotografía de ${cancha.titulo}" style="height: 180px; object-fit: cover;">
          <span class="badge bg-dark position-absolute top-0 start-0 m-2">${cancha.categoria}</span>
          <span class="badge bg-success position-absolute top-0 end-0 m-2">🟢 Libre</span>
        </div>
        <div class="card-body d-flex flex-column justify-content-between">
          <div>
            <h5 class="card-title fw-bold">${cancha.titulo}</h5>
            <p class="small text-white mb-2">⚽ ${cancha.descripcion}</p>
            <p class="small text-white mb-2"><i class="bi bi-clock me-1"></i> Horario: ${cancha.disponibilidad.horaInicio} - ${cancha.disponibilidad.horaFin}</p>
            <div class="d-flex flex-wrap gap-1 mb-3">
              ${serviciosHTML || '<span class="text-muted small">Sin servicios extra</span>'}
            </div>
          </div>
          <div class="d-flex justify-content-between align-items-center border-top border-secondary pt-3 mt-auto">
            <div>
              <a href="${cancha.enlaceMaps}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-light btn-sm">
                <i class="bi bi-geo-alt"></i> Ver mapa
              </a>
            </div>
            <!-- L Enlace directo a reserva.html para llevar la cancha seleccionada y guardar preselección -->
            <a href="reserva.html?cancha=${encodeURIComponent(cancha.id)}" class="btn btn-info fw-semibold px-4 text-dark btn-reservar-cancha">
              Reservar
            </a>
          </div>
        </div>
      </div>
    `;

    // L Guarda la preselección de esta cancha (y datos de usuario si hay sesión) al pulsar "Reservar" en su tarjeta
    col.querySelector(".btn-reservar-cancha")?.addEventListener("click", () => guardarPreseleccion(cancha));

    contenedorCatalogo.appendChild(col);
  });
}

// Se ejecuta automáticamente al cargar la página
document.addEventListener("DOMContentLoaded", () => {
  cargarCatalogoPublico();
});