import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth } from "../../../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../../../configuracion/api.js";

const URL_CAMPOS_ESTUDIO = `${API_BASE}/api/docente/examenes/campos-estudio`;

function establecerOpcionInicial(selector, texto) {
    selector.replaceChildren();

    const opcion = document.createElement("option");
    opcion.value = "";
    opcion.textContent = texto;
    selector.appendChild(opcion);
}

function esperarSesionFirebase() {
    return new Promise((resolve, reject) => {
        const cancelar = onAuthStateChanged(
            auth,
            (usuario) => {
                cancelar();
                resolve(usuario);
            },
            (error) => {
                cancelar();
                reject(error);
            }
        );
    });
}

/**
 * Carga los campos de estudio disponibles para el docente autenticado.
 * Utiliza el mismo endpoint de consulta que Configuración de exámenes.
 */
export async function inicializarSeleccionCampoEstudio() {
    const selector = document.getElementById("campo-estudio");
    const estado = document.getElementById("estado-campo-estudio");

    if (!selector) {
        console.error("No se encontró el selector de campo de estudio.");
        return;
    }

    const informar = (mensaje) => {
        if (estado) estado.textContent = mensaje;
    };

    establecerOpcionInicial(selector, "Cargando campos de estudio...");
    selector.disabled = true;
    informar("Consultando los campos de estudio disponibles.");

    try {
        const usuario = await esperarSesionFirebase();

        if (!usuario) {
            throw new Error("No hay una sesión docente activa. Inicia sesión nuevamente.");
        }

        const token = await usuario.getIdToken();
        const respuesta = await fetch(URL_CAMPOS_ESTUDIO, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!respuesta.ok) {
            if (respuesta.status === 401 || respuesta.status === 403) {
                throw new Error("La sesión no está autorizada para consultar los campos de estudio.");
            }

            throw new Error("No se pudieron cargar los campos de estudio. Inténtalo nuevamente.");
        }

        const datos = await respuesta.json();
        const campos = Array.isArray(datos.campos) ? datos.campos : [];

        establecerOpcionInicial(selector, "Selecciona un campo de estudio");

        for (const campo of campos) {
            if (!campo || campo.id == null || !campo.nombre) continue;

            const opcion = document.createElement("option");
            opcion.value = String(campo.id);
            opcion.textContent = String(campo.nombre);
            selector.appendChild(opcion);
        }

        if (selector.options.length === 1) {
            establecerOpcionInicial(selector, "No hay campos de estudio registrados");
            informar("No hay campos de estudio disponibles para esta cuenta.");
            return;
        }

        selector.disabled = false;
        informar("Selecciona el campo de estudio para continuar.");
    } catch (error) {
        establecerOpcionInicial(selector, "No fue posible cargar los campos");
        informar(error.message || "Ocurrió un error al consultar los campos de estudio.");
        console.error("Error al cargar campos de estudio:", error);
    }
}
