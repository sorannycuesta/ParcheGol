/* api.js - Cliente HTTP del backend de ParcheGol.
   Cargar después de config.js y sesion.js. */
const Api = (() => {
    class ErrorApi extends Error {
        constructor(status, mensaje, campos = {}) {
            super(mensaje);
            this.status = status;
            this.campos = campos;
        }
    }

    /* Llama al backend y devuelve el JSON o null (204).
       - conToken: false evita mandar el Bearer (login y registro).
       - Los errores del backend vienen como { status, mensaje, campos }. */
    async function pedir(ruta, { metodo = "GET", cuerpo, conToken = true } = {}) {
        const encabezados = { Accept: "application/json" };
        if (cuerpo !== undefined) encabezados["Content-Type"] = "application/json";

        const token = conToken ? Sesion.leerToken() : null;
        if (token) encabezados["Authorization"] = `Bearer ${token}`;

        let respuesta;
        try {
            respuesta = await fetch(API_URL + ruta, {
                method: metodo,
                headers: encabezados,
                body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
            });
        } catch {
            throw new ErrorApi(
                0,
                "No se pudo conectar con el servidor. Puede estar apagado, despertando en Render (tarda hasta un minuto) o bloqueado por CORS."
            );
        }

        if (respuesta.status === 204) return null;

        const datos = await respuesta.json().catch(() => null);
        if (respuesta.ok) return datos;

        // Token vencido o inválido en una petición autenticada
        if (respuesta.status === 401 && token) {
            Sesion.cerrar();
            throw new ErrorApi(401, "Tu sesión venció. Vuelve a ingresar.");
        }

        if (respuesta.status === 403) {
            throw new ErrorApi(403, "Tu cuenta no tiene permiso para hacer esto.");
        }

        throw new ErrorApi(
            respuesta.status,
            datos?.mensaje ?? `El servidor respondió ${respuesta.status}.`,
            datos?.campos ?? {}
        );
    }

    return { pedir, ErrorApi };
})();

window.Api = Api;
