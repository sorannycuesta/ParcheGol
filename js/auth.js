/* auth.js - Registro, login y sesión de ParcheGol contra el backend.
   Requiere config.js, sesion.js y api.js cargados antes.
   Mantiene la misma interfaz global (Auth) que usan login.js, registro.js,
   main.js, admin.html y reserva.html. */
const Auth = (() => {
    const ROL_CLIENTE = "cliente";
    const ROL_ADMIN = "administrador";
    const CLAVE_PENDIENTE = "reservaPendienteParcheGol";

    // El backend usa admin / usuario; el front históricamente usó administrador / cliente
    const ROLES_BACKEND = { admin: ROL_ADMIN, usuario: ROL_CLIENTE };

    const RUTAS = {
        [ROL_CLIENTE]: "index.html",
        [ROL_ADMIN]: "admin.html",
    };

    function normalizarRol(rolBackend) {
        return ROLES_BACKEND[String(rolBackend || "").trim().toLowerCase()] ?? ROL_CLIENTE;
    }

    // Convierte el UsuarioResponse del backend al formato de sesión del front
    function perfilDesde(usuario) {
        return {
            id: usuario.idUsuario,
            nombre: usuario.nombreCompleto,
            email: usuario.correo,
            telefono: usuario.telefono,
            rol: normalizarRol(usuario.rol),
            inicio: new Date().toISOString(),
        };
    }

    /* ---------- Cuenta ---------- */

    // datos = { nombreCompleto, telefono, correo, contrasena }
    async function registrarUsuario(datos) {
        try {
            const usuario = await Api.pedir("/api/auth/registro", {
                metodo: "POST",
                cuerpo: datos,
                conToken: false,
            });
            return { ok: true, usuario };
        } catch (error) {
            return { ok: false, error: error.message, campos: error.campos ?? {} };
        }
    }

    /* ---------- Sesión ---------- */

    async function iniciarSesion(correo, contrasena) {
        // Evita enviar un Bearer viejo: un 401 aquí debe significar "credenciales inválidas"
        Sesion.cerrar();

        try {
            const { token } = await Api.pedir("/api/auth/login", {
                metodo: "POST",
                cuerpo: { correo: String(correo).trim(), contrasena },
                conToken: false,
            });

            Sesion.guardarToken(token);

            // El JWT solo trae correo y rol: el nombre, id y teléfono salen de /yo
            const usuario = await Api.pedir("/api/usuarios/yo");
            const sesion = perfilDesde(usuario);

            Sesion.guardarPerfil(sesion);
            return { ok: true, sesion };
        } catch (error) {
            Sesion.cerrar();
            return { ok: false, error: error.message, campos: error.campos ?? {} };
        }
    }

    function obtenerSesion() {
        return Sesion.leerPerfil();
    }

    function estaAutenticado() {
        return obtenerSesion() !== null;
    }

    function obtenerRol() {
        return obtenerSesion()?.rol ?? null;
    }

    function esAdmin() {
        return obtenerRol() === ROL_ADMIN;
    }

    function cerrarSesion(destino = "index.html") {
        Sesion.cerrar();
        if (destino) window.location.href = destino;
    }

    /* ---------- Reserva pendiente (visitante que debe iniciar sesión) ---------- */

    function guardarReservaPendiente(url = window.location.pathname.split("/").pop() + window.location.search) {
        sessionStorage.setItem(CLAVE_PENDIENTE, url);
    }

    function tomarReservaPendiente() {
        const url = sessionStorage.getItem(CLAVE_PENDIENTE);
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        return url;
    }

    /* ---------- Redirección ---------- */

    function rutaPorRol(rol) {
        return RUTAS[rol] ?? "index.html";
    }

    // Despues del login:
    // 1) Si venía de una pagina protegida (ej. reserva.html?cancha=5), vuelve allá
    // 2) Si no, va a la página de su rol: admin -> admin.html, cliente -> index.html
    function redirigirSegunRol() {
        if (!estaAutenticado()) {
            window.location.href = "login.html";
            return;
        }

        const pendiente = tomarReservaPendiente();
        // Solo páginas locales del proyecto ("algo.html" con o sin ?parámetros), nunca otro sitio
        if (pendiente && /^[\w-]+\.html(\?.*)?$/.test(pendiente)) {
            window.location.href = pendiente;
            return;
        }

        window.location.href = rutaPorRol(obtenerRol());
    }

    /* ---------- Guards de página ---------- */

    // Solo admin:  Auth.protegerPagina([Auth.ROL_ADMIN])
    // Cualquier sesión:  Auth.protegerPagina()
    function protegerPagina(rolesPermitidos = null) {
        const rol = obtenerRol();

        if (!rol) {
            guardarReservaPendiente();
            document.documentElement.style.display = "none";
            window.location.replace("login.html");
            return false;
        }

        if (rolesPermitidos && !rolesPermitidos.includes(rol)) {
            document.documentElement.style.display = "none";
            window.location.replace(rutaPorRol(rol));
            return false;
        }
        return true;
    }

    // Para login/registro: si ya hay sesión no tiene sentido mostrarlos
    function redirigirSiAutenticado() {
        if (estaAutenticado()) {
            window.location.replace("index.html");
        }
    }

    return {
        ROL_CLIENTE,
        ROL_ADMIN,
        registrarUsuario,
        iniciarSesion,
        cerrarSesion,
        obtenerSesion,
        obtenerRol,
        estaAutenticado,
        esAdmin,
        guardarReservaPendiente,
        tomarReservaPendiente,
        redirigirSegunRol,
        protegerPagina,
        redirigirSiAutenticado,
    };
})();
