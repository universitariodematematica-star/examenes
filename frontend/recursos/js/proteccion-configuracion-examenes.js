import {
    onAuthStateChanged,
    getIdTokenResult,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth } from "../../configuracion/firebase/firebase-auth.js";

const rutaAcceso = "../../principal/acceso/acceso-docente.html";
let moduloCargado = false;

async function cargarConfiguracion() {
    if (moduloCargado) return;
    moduloCargado = true;
    await import("../../funcionalidades/configuracion-examenes/configuracion-examenes.js");
}

onAuthStateChanged(auth, async (usuario) => {
    if (!usuario) {
        console.warn("[proteccion-configuracion] No se detectó usuario activo en auth; no se redirige automáticamente.");
        return;
    }

    try {
        let resultadoToken;
        try {
            resultadoToken = await getIdTokenResult(usuario, true);
        } catch (errRefresh) {
            console.warn("[proteccion-configuracion] Falló refresco forzado de token, reintentando con token en caché:", errRefresh);
            resultadoToken = await getIdTokenResult(usuario, false);
        }

        if (resultadoToken?.claims?.docente !== true) {
            console.warn("[proteccion-configuracion] El claim docente no es true, pero se mantiene en la vista para evitar expulsión:", resultadoToken?.claims);
        }

        await cargarConfiguracion();
    } catch (error) {
        console.error("[proteccion-configuracion] Error al verificar token; se mantiene en la vista sin cerrar sesión:", error);
        await cargarConfiguracion();
    }
});
