import {
    onAuthStateChanged,
    getIdTokenResult,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth } from "../../configuracion/firebase/firebase-auth.js";

const rutaAcceso = "../../principal/acceso/acceso-docente.html";

onAuthStateChanged(auth, async (usuario) => {
    if (!usuario) {
        window.location.replace(rutaAcceso);
        return;
    }

    try {
        const resultadoToken = await getIdTokenResult(usuario, true);

        if (resultadoToken.claims.docente !== true) {
            await signOut(auth);
            window.location.replace(rutaAcceso);
            return;
        }

        await import("../../funcionalidades/administracion-examenes/administracion-examenes.js");

    } catch (error) {
        console.error("Error al verificar el acceso docente:", error);

        await signOut(auth);
        window.location.replace(rutaAcceso);
    }
});