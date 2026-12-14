import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../configuracion/api.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { crearMotorVistaEstudiantes } from "./motores/motor-vista-estudiantes.js";

const cuerpoTabla = document.getElementById("tabla-estudiantes");

const parametrosURL = new URLSearchParams(window.location.search);
const grupoId = parametrosURL.get("grupoId");

const API_ESTUDIANTES =
    API_BASE + "/api/docente/estudiantes";


const API_GRUPOS =
    API_BASE + "/api/docente/grupos";
let integrantesActuales = new Set();
const motorVistaEstudiantes = crearMotorVistaEstudiantes({
    cuerpoTabla,
    grupoId
});

const { mostrarMensaje, mostrarEstudiantes, actualizarSeleccion } = motorVistaEstudiantes;

function esperarSesion() {
    return new Promise((resolve, reject) => {
        const cancelar = onAuthStateChanged(
            auth,
            (usuario) => {
                cancelar();
                resolve(usuario);
            },
            reject
        );
    });
}

async function obtenerIntegrantesGrupo(grupoId, token) {
    const respuesta = await fetch(
        `${API_GRUPOS}/${encodeURIComponent(grupoId)}/integrantes`,
        {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    );

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
        throw new Error(
            resultado.error ||
            `No se pudieron consultar los integrantes. HTTP ${respuesta.status}.`
        );
    }

    if (!Array.isArray(resultado.estudiantes)) {
        throw new Error("El servidor no devolvi� una lista v�lida de integrantes.");
    }

    return new Set(
        resultado.estudiantes.map((estudiante) => estudiante.uid)
    );
}
async function confirmarAsignacion() {
    const botonConfirmar = document.getElementById("boton-confirmar-asignacion");
    const contador = document.getElementById("contador-seleccionados");

    if (!grupoId || !botonConfirmar) {
        return;
    }

    const uidsSeleccionados = new Set(
        Array.from(
            cuerpoTabla.querySelectorAll(".seleccion-estudiante:checked")
        ).map((casilla) => casilla.dataset.uid)
    );

    const uidsParaAsignar = [...uidsSeleccionados].filter(
        (uid) => !integrantesActuales.has(uid)
    );

    const uidsParaDesasignar = [...integrantesActuales].filter(
        (uid) => !uidsSeleccionados.has(uid)
    );

    if (uidsParaAsignar.length === 0 && uidsParaDesasignar.length === 0) {
        return;
    }

    const textoOriginal = botonConfirmar.textContent;

    botonConfirmar.disabled = true;
    botonConfirmar.textContent = "Guardando cambios...";

    let asignacionesGuardadas = false;
    let desasignacionesGuardadas = false;

    try {
        const usuario = await esperarSesion();

        if (!usuario) {
            throw new Error("Debes iniciar sesi�n como docente para guardar los cambios.");
        }

        const token = await usuario.getIdToken();

        if (uidsParaAsignar.length > 0) {
            const respuesta = await fetch(
                `${API_GRUPOS}/${encodeURIComponent(grupoId)}/integrantes`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ uids: uidsParaAsignar })
                }
            );

            const resultado = await respuesta.json().catch(() => ({}));

            if (!respuesta.ok) {
                throw new Error(
                    resultado.error ||
                    `No se pudieron asignar los estudiantes. HTTP ${respuesta.status}.`
                );
            }

            asignacionesGuardadas = true;
        }

        if (uidsParaDesasignar.length > 0) {
            const respuesta = await fetch(
                `${API_GRUPOS}/${encodeURIComponent(grupoId)}/integrantes`,
                {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ uids: uidsParaDesasignar })
                }
            );

            const resultado = await respuesta.json().catch(() => ({}));

            if (!respuesta.ok) {
                throw new Error(
                    resultado.error ||
                    `No se pudieron desasignar los estudiantes. HTTP ${respuesta.status}.`
                );
            }

            desasignacionesGuardadas = true;
        }

        await cargarEstudiantes();

        if (contador) {
            contador.textContent = "Cambios guardados correctamente.";
        }

    } catch (error) {
        console.error("Error al guardar los cambios del grupo:", error);

        if (asignacionesGuardadas || desasignacionesGuardadas) {
            await cargarEstudiantes();

            if (contador) {
                contador.textContent =
                    `Actualizaci�n parcial: ${error.message} ` +
                    "Se volvi� a consultar el estado actual del grupo.";
            }
        } else if (contador) {
            contador.textContent =
                error.message || "No se pudieron guardar los cambios.";
        }

    } finally {
        botonConfirmar.textContent = textoOriginal;
        actualizarSeleccion();
    }
}

async function cargarEstudiantes() {
    mostrarMensaje("Consultando estudiantes...");

    try {
        const usuario = await esperarSesion();

        if (!usuario) {
            throw new Error("Debes iniciar sesi�n como docente para consultar los estudiantes.");
        }

        const token = await usuario.getIdToken();

        const respuesta = await fetch(API_ESTUDIANTES, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            if (respuesta.status === 401 || respuesta.status === 403) {
                throw new Error("No tienes autorizaci�n docente para consultar este listado.");
            }

            throw new Error(
                resultado.error ||
                `No se pudo consultar el listado. HTTP ${respuesta.status}.`
            );
        }

        if (!Array.isArray(resultado.estudiantes)) {
            throw new Error("El servidor no devolvi� una lista v�lida de estudiantes.");
        }

        integrantesActuales = new Set();

        if (grupoId) {
            integrantesActuales = await obtenerIntegrantesGrupo(grupoId, token);
        }

        mostrarEstudiantes(resultado.estudiantes, integrantesActuales);

    } catch (error) {
        console.error("Error al cargar estudiantes:", error);
        mostrarMensaje(error.message || "Ocurri� un error al consultar los estudiantes.");
    }
}

if (grupoId) {
    const botonConfirmar = document.getElementById("boton-confirmar-asignacion");

    if (botonConfirmar) {
        botonConfirmar.addEventListener("click", confirmarAsignacion);
    }
}
cargarEstudiantes();
