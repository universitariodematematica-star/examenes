import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth } from "../../../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../../../configuracion/api.js";

const API_GRUPOS = `${API_BASE}/api/docente/grupos`;

function esperarSesion() {
    return new Promise((resolve, reject) => {
        let cancelar = () => {};

        cancelar = onAuthStateChanged(
            auth,
            (usuario) => {
                cancelar();
                resolve(usuario);
            },
            reject
        );
    });
}

function establecerOpcion(selector, texto) {
    selector.replaceChildren();

    const opcion = document.createElement("option");
    opcion.value = "";
    opcion.textContent = texto;
    selector.appendChild(opcion);
}

function mostrarEstado(elemento, mensaje) {
    if (elemento) {
        elemento.textContent = mensaje;
    }
}

/**
 * Consulta todos los grupos disponibles mediante el endpoint existente.
 * Este módulo solo lee datos: no crea ni modifica grupos.
 */
export async function inicializarSeleccionGrupos() {
    const selector = document.getElementById("grupo");
    const estado = document.getElementById("estado-grupo");

    if (!selector) {
        console.error("No se encontró el selector de grupos.");
        return;
    }

    selector.disabled = true;
    establecerOpcion(selector, "Preparando consulta...");
    mostrarEstado(estado, "Esperando la sesión docente.");

    try {
        const usuario = await esperarSesion();

        if (!usuario) {
            establecerOpcion(selector, "Inicia sesión para consultar los grupos");
            mostrarEstado(estado, "Debes iniciar sesión como docente.");
            return;
        }

        mostrarEstado(estado, "Consultando los grupos registrados...");
        const token = await usuario.getIdToken();

        const respuesta = await fetch(API_GRUPOS, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(
                datos.error || `No se pudieron consultar los grupos (HTTP ${respuesta.status}).`
            );
        }

        if (!Array.isArray(datos.grupos)) {
            throw new Error("El servidor no devolvió una lista válida de grupos.");
        }

        establecerOpcion(
            selector,
            datos.grupos.length > 0
                ? "Selecciona un grupo"
                : "No hay grupos registrados"
        );

        for (const grupo of datos.grupos) {
            if (!grupo || typeof grupo.id !== "string" || typeof grupo.nombre !== "string") {
                continue;
            }

            const opcion = document.createElement("option");
            opcion.value = grupo.id;
            opcion.textContent = grupo.nombre;
            selector.appendChild(opcion);
        }

        selector.disabled = selector.options.length <= 1;
        mostrarEstado(
            estado,
            selector.disabled
                ? "Todavía no hay grupos disponibles."
                : `${selector.options.length - 1} grupo(s) disponible(s).`
        );

    } catch (error) {
        console.error("Error al cargar los grupos:", error);
        establecerOpcion(selector, "No se pudieron cargar los grupos");
        selector.disabled = true;
        mostrarEstado(estado, error.message || "Ocurrió un error al consultar los grupos.");
    }
}
