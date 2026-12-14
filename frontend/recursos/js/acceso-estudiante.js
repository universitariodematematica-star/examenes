import {
    signInWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { authEstudiante } from "../../configuracion/firebase/firebase-auth-estudiante.js";
import { API_BASE } from "../../configuracion/api.js";

const API_VERIFICACION =
    API_BASE + "/api/estudiante/verificacion";

const RUTA_PANEL =
    "./panel-estudiante.html";

const formulario = document.getElementById(
    "formulario-acceso-estudiante"
);

const campoCorreo = document.getElementById(
    "correo-estudiante"
);

const campoContrasena = document.getElementById(
    "contrasena-estudiante"
);

const botonIngresar = document.getElementById(
    "boton-iniciar-sesion"
);

const estadoAcceso = document.getElementById(
    "estado-acceso"
);

function mostrarEstado(mensaje) {
    estadoAcceso.textContent = mensaje;
}

formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const correo = campoCorreo.value.trim();
    const contrasena = campoContrasena.value;

    botonIngresar.disabled = true;
    mostrarEstado("Verificando credenciales...");

    try {
        const credencial = await signInWithEmailAndPassword(
            authEstudiante,
            correo,
            contrasena
        );

        const token = await credencial.user.getIdToken();

        mostrarEstado("Verificando autorización de estudiante...");

        const respuesta = await fetch(API_VERIFICACION, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok || resultado.estado !== "autorizado") {
            await signOut(authEstudiante);

            mostrarEstado(
                resultado.error ||
                "Esta cuenta no tiene autorizaci�n de acceso estudiantil."
            );

            return;
        }

        window.location.replace(RUTA_PANEL);

    } catch (error) {
        console.error("Error al iniciar sesi�n como estudiante:", error);

        if (authEstudiante.currentUser) {
            try {
                await signOut(authEstudiante);
            } catch (errorSalida) {
                console.error("Error al cerrar la sesi�n:", errorSalida);
            }
        }

        const mensajes = {
            "auth/invalid-credential":
                "El correo o la contrase�a son incorrectos.",

            "auth/invalid-email":
                "El formato del correo electr�nico no es v�lido.",

            "auth/user-disabled":
                "Esta cuenta se encuentra deshabilitada.",

            "auth/too-many-requests":
                "Demasiados intentos. Int�ntalo m�s tarde.",

            "auth/network-request-failed":
                "No se pudo conectar con el servicio de autenticaci�n."
        };

        mostrarEstado(
            mensajes[error.code] ||
            "No se pudo verificar el acceso. Comprueba la conexi�n con el servidor."
        );

    } finally {
        botonIngresar.disabled = false;
    }
});

