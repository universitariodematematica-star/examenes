import {
    onAuthStateChanged,
    getIdTokenResult,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth } from "../../configuracion/firebase/firebase-auth.js";

const rutaAcceso = "../../principal/acceso/acceso-docente.html";
const contenedorConstructor = document.querySelector(".constructor");
const botonCerrarSesion = document.getElementById("cerrar-sesion-docente");

let constructorCargado = false;

if (botonCerrarSesion) {
    botonCerrarSesion.addEventListener("click", async () => {
        botonCerrarSesion.disabled = true;
        botonCerrarSesion.textContent = "Cerrando sesion...";

        try {
            await signOut(auth);
            window.location.replace(rutaAcceso);
        } catch (error) {
            console.error("Error al cerrar la sesion:", error);
            botonCerrarSesion.disabled = false;
            botonCerrarSesion.textContent = "Cerrar sesion";
            alert("No se pudo cerrar la sesion. Intentalo nuevamente.");
        }
    });
}

onAuthStateChanged(auth, async (usuario) => {
    if (!usuario) {
        window.location.replace(rutaAcceso);
        return;
    }

    try {
        const resultadoToken = await getIdTokenResult(usuario, false);

        if (resultadoToken.claims.docente !== true) {
            console.warn("El usuario autenticado no tiene el claim docente activo.");
            await signOut(auth);
            window.location.replace(rutaAcceso);
            return;
        }

        if (contenedorConstructor) {
            contenedorConstructor.hidden = false;
        }

        if (!constructorCargado) {
            constructorCargado = true;
            await import("../../funcionalidades/constructor-examenes/constructor-examenes.js");
        }
    } catch (error) {
        console.error("Error al verificar o cargar el constructor docente:", error);
    }
});
