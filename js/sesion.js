/* sesion.js - Guarda el token JWT y el perfil del usuario en sessionStorage.
   sessionStorage: la sesión vive en la pestaña actual y muere al cerrarla, así
   el token queda menos expuesto que en localStorage. No se guarda la contraseña.
   Cargar antes de api.js y auth.js. */
const Sesion = (() => {
    const CLAVE_TOKEN = "parchegol.token";
    const CLAVE_PERFIL = "sesionParcheGol"; // misma clave que usaba la etapa sin backend
    const CLAVES_SIMULADAS = ["usuariosParcheGol"]; // cuentas falsas con contraseña en texto plano

    /* ---------- Token ---------- */

    function guardarToken(token) {
        sessionStorage.setItem(CLAVE_TOKEN, token);
    }

    // Devuelve el token solo si existe y no ha expirado
    function leerToken() {
        const token = sessionStorage.getItem(CLAVE_TOKEN);
        if (!token) return null;
        const datos = leerDatos(token);
        if (!datos || (datos.exp && datos.exp * 1000 <= Date.now())) {
            cerrar();
            return null;
        }
        return token;
    }

    // Datos del JWT (sub = correo, rol, exp). No sirve para validar nada: el servidor lo hace.
    function usuarioToken() {
        const token = leerToken();
        if (!token) return null;
        const datos = leerDatos(token) ?? {};
        return { correo: datos.sub, rol: datos.rol, expira: datos.exp ? datos.exp * 1000 : null };
    }

    /* ---------- Perfil ---------- */

    function guardarPerfil(perfil) {
        sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfil));
    }

    function leerPerfil() {
        if (!leerToken()) return null;
        try {
            return JSON.parse(sessionStorage.getItem(CLAVE_PERFIL));
        } catch {
            return null;
        }
    }

    function guardar(token, perfil) {
        guardarToken(token);
        guardarPerfil(perfil);
    }

    function cerrar() {
        sessionStorage.removeItem(CLAVE_TOKEN);
        sessionStorage.removeItem(CLAVE_PERFIL);
        sessionStorage.removeItem("reservaPendienteParcheGol");
    }

    /* ---------- Interno ---------- */

    function leerDatos(token) {
        try {
            let base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
            base64 = base64.padEnd(base64.length + (4 - (base64.length % 4)) % 4, "=");
            const bytes = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
            return JSON.parse(new TextDecoder().decode(bytes));
        } catch {
            return null;
        }
    }

    // Elimina restos de la versión anterior, que simulaba las cuentas con localStorage
    function limpiarDatosSimulados() {
        localStorage.removeItem(CLAVE_PERFIL);
        CLAVES_SIMULADAS.forEach((clave) => localStorage.removeItem(clave));
    }

    limpiarDatosSimulados();

    return { guardar, guardarToken, guardarPerfil, leerToken, leerPerfil, usuarioToken, cerrar };
})();

window.Sesion = Sesion;
