/* config.js - URL base del backend.
   Cargar antes de sesion.js, api.js y auth.js.

   OJO: location.hostname NO incluye el puerto. Si Live Server abre en
   localhost:5503, hostname sigue siendo "localhost". El puerto no decide
   la URL; solo decide el header Origin que el backend debe permitir por CORS.

   USAR_BACKEND_LOCAL:
   - true  -> el front en tu máquina habla con http://localhost:8080
              (necesitas el backend corriendo localmente).
   - false -> el front en tu máquina habla con el backend de Render
              (necesitas tu puerto local permitido en CORS_ORIGENES).
   En producción (cualquier dominio desplegado) siempre usa Render. */
const USAR_BACKEND_LOCAL = false;

const BACKEND_LOCAL = "http://localhost:8080";
const BACKEND_DEPLOY = "https://backparchegol.onrender.com";

const enMiComputador = ["localhost", "127.0.0.1", ""].includes(location.hostname);

window.API_URL = enMiComputador && USAR_BACKEND_LOCAL ? BACKEND_LOCAL : BACKEND_DEPLOY;
