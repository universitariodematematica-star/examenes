import {
    signInWithEmailAndPassword,
    getIdTokenResult,
    signOut,
    sendPasswordResetEmail,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth } from "../../configuracion/firebase/firebase-auth.js";

const formulario = document.getElementById("formulario-acceso-docente");
const campoCorreo = document.getElementById("correo-docente");
const campoContrasena = document.getElementById("contrasena-docente");
const botonIngresar = document.getElementById("boton-iniciar-sesion");
const botonRecuperar = document.getElementById("recuperar-contrasena");
const estadoAcceso = document.getElementById("estado-acceso");

const rutaPanelDocente = "../panel-docente/panel-docente.html";

function mostrarEstado(mensaje) {
    estadoAcceso.textContent = mensaje;
}

async function comprobarPermisoDocente(usuario) {
    const resultadoToken = await getIdTokenResult(usuario, true);
    return resultadoToken.claims.docente === true;
}

onAuthStateChanged(auth, async (usuario) => {
    if (!usuario) {
        return;
    }

    try {
        const autorizado = await comprobarPermisoDocente(usuario);

        if (autorizado) {
            window.location.replace(rutaPanelDocente);
            return;
        }

        await signOut(auth);
        mostrarEstado("Esta cuenta no tiene permisos de acceso docente.");
    } catch (error) {
        console.error("Error al verificar la sesión:", error);
        mostrarEstado("No se pudo verificar la autorización de la cuenta.");
    }
});

formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const correo = campoCorreo.value.trim();
    const contrasena = campoContrasena.value;

    botonIngresar.disabled = true;
    mostrarEstado("Verificando credenciales...");

    try {
        const credencial = await signInWithEmailAndPassword(
            auth,
            correo,
            contrasena
        );

        const autorizado = await comprobarPermisoDocente(credencial.user);

        if (!autorizado) {
            await signOut(auth);
            mostrarEstado("Esta cuenta no tiene permisos de acceso docente.");
            return;
        }

        window.location.replace(rutaPanelDocente);

    } catch (error) {
        console.error("Error al iniciar sesión:", error);

        const mensajes = {
            "auth/invalid-credential": "El correo o la contraseña son incorrectos.",
            "auth/invalid-email": "El formato del correo electrónico no es válido.",
            "auth/user-disabled": "Esta cuenta se encuentra deshabilitada.",
            "auth/too-many-requests": "Demasiados intentos. Inténtalo más tarde.",
            "auth/network-request-failed": "No se pudo conectar con el servicio de autenticación."
        };

        mostrarEstado(
            mensajes[error.code] || "No se pudo iniciar sesión. Verifica tus datos."
        );

    } finally {
        botonIngresar.disabled = false;
    }
});

botonRecuperar.addEventListener("click", async () => {
    const correo = campoCorreo.value.trim();

    if (!correo) {
        mostrarEstado("Escribe tu correo electrónico para recuperar la contraseña.");
        campoCorreo.focus();
        return;
    }

    try {
        await sendPasswordResetEmail(auth, correo);
        mostrarEstado("Si el correo está registrado, Firebase enviará las instrucciones de recuperación.");

    } catch (error) {
        console.error("Error al solicitar recuperación:", error);
        mostrarEstado("No se pudo solicitar la recuperación. Verifica el correo e inténtalo nuevamente.");
    }
});
