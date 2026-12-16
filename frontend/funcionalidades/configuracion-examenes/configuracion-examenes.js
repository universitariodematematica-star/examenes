import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../configuracion/api.js";
import { crearMotorTiempoAleatorizacion } from "./motores/motor-tiempo-aleatorizacion.js";
import { crearMotorSeleccionPreguntas } from "./motores/motor-seleccion-preguntas.js";
import { crearMotorPuntuacion } from "./motores/motor-puntuacion.js";

const selectorCampo = document.getElementById("campo-estudio-configuracion");
const selectorExamen = document.getElementById("examen-configuracion");

const API = API_BASE + "/api/docente/examenes";

function establecerOpcion(selector, texto) {
    selector.replaceChildren();

    const opcion = document.createElement("option");
    opcion.value = "";
    opcion.textContent = texto;

    selector.appendChild(opcion);
}

async function obtenerToken() {
    const usuario = auth.currentUser;

    if (!usuario) {
        throw new Error("No hay una sesión docente activa.");
    }

    return await usuario.getIdToken();
}

async function cargarCamposEstudio() {
    establecerOpcion(selectorCampo, "Cargando campos de estudio...");
    selectorCampo.disabled = true;

    establecerOpcion(selectorExamen, "Primero selecciona un campo de estudio");
    selectorExamen.disabled = true;

    const parametros = new URLSearchParams(window.location.search);
    const campoSolicitado = parametros.get("campoEstudioId");
    const examenSolicitado = parametros.get("examenId");

    try {
        const token = await obtenerToken();

        const respuesta = await fetch(`${API}/campos-estudio`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (!respuesta.ok) {
            throw new Error("No se pudieron consultar los campos de estudio.");
        }

        const datos = await respuesta.json();

        establecerOpcion(selectorCampo, "Selecciona un campo de estudio");

        for (const campo of datos.campos || []) {
            const opcion = document.createElement("option");
            opcion.value = campo.id;
            opcion.textContent = campo.nombre;

            selectorCampo.appendChild(opcion);
        }

        selectorCampo.disabled = false;

        if (!datos.campos || datos.campos.length === 0) {
            establecerOpcion(selectorCampo, "No hay campos de estudio registrados");
            return;
        }

        const campoExiste = datos.campos.some(
            (campo) => campo.id === campoSolicitado
        );

        if (campoSolicitado && campoExiste) {
            selectorCampo.value = campoSolicitado;

            await cargarExamenes(campoSolicitado);

            const examenExiste = Array.from(selectorExamen.options).some(
                (opcion) => opcion.value === examenSolicitado
            );

            if (examenSolicitado && examenExiste) {
                selectorExamen.value = examenSolicitado;

                selectorExamen.dispatchEvent(
                    new Event("change")
                );
            }
        }

    } catch (error) {
        console.error("Error al cargar los campos de estudio:", error);
        establecerOpcion(selectorCampo, "No se pudieron cargar los campos");
        selectorCampo.disabled = true;
    }
}

async function cargarExamenes(campoEstudioId) {
    establecerOpcion(selectorExamen, "Cargando exámenes...");
    selectorExamen.disabled = true;

    try {
        const token = await obtenerToken();

        const respuesta = await fetch(
            `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes`,
            {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        if (!respuesta.ok) {
            throw new Error("No se pudieron consultar los exámenes.");
        }

        const datos = await respuesta.json();
        const examenes = datos.examenes || [];

        establecerOpcion(
            selectorExamen,
            examenes.length > 0
                ? "Selecciona un examen"
                : "No hay exámenes en este campo"
        );

        for (const examen of examenes) {
            const opcion = document.createElement("option");
            opcion.value = examen.id;
            opcion.textContent = examen.nombre;

            selectorExamen.appendChild(opcion);
        }

        selectorExamen.disabled = examenes.length === 0;

    } catch (error) {
        console.error("Error al cargar los exámenes:", error);
        establecerOpcion(selectorExamen, "No se pudieron cargar los exámenes");
        selectorExamen.disabled = true;
    }
}

selectorCampo.addEventListener("change", async () => {
    const campoEstudioId = selectorCampo.value;

    if (!campoEstudioId) {
        establecerOpcion(selectorExamen, "Primero selecciona un campo de estudio");
        selectorExamen.disabled = true;
        return;
    }

    await cargarExamenes(campoEstudioId);
});


// Elementos del estado del examen
const selectorEstadoExamen = document.getElementById("selector-estado-examen");
const botonGuardarEstadoExamen = document.getElementById("guardar-estado-examen");
const estadoEstadoExamen = document.getElementById("estado-estado-examen");
const indicadorBorrador = document.getElementById("indicador-borrador");
const erroresPublicacion = document.getElementById("errores-publicacion-examen");

let estadoServidorConfirmado = null;
let examenEstadoCargado = null;
const solicitudesBorrador = new Map();
const cambiosPendientesBorrador = new Set();
const cambiosPendientesConfiguracion = new Map();

function obtenerClaveExamenActual() {
    return selectorCampo.value && selectorExamen.value
        ? selectorCampo.value + ":" + selectorExamen.value
        : null;
}

function obtenerCambiosPendientesActuales() {
    const clave = obtenerClaveExamenActual();
    return clave ? Array.from(cambiosPendientesConfiguracion.get(clave)?.values() || []) : [];
}

let claveExamenSeleccionado = obtenerClaveExamenActual();

function limpiarPendientesAlCambiarSeleccion() {
    const nuevaClave = obtenerClaveExamenActual();

    if (claveExamenSeleccionado && claveExamenSeleccionado !== nuevaClave) {
        cambiosPendientesConfiguracion.delete(claveExamenSeleccionado);
    }

    claveExamenSeleccionado = nuevaClave;
}

selectorCampo.addEventListener("change", limpiarPendientesAlCambiarSeleccion);
selectorExamen.addEventListener("change", limpiarPendientesAlCambiarSeleccion);

async function marcarExamenBorrador(seccion, etiqueta) {
    const campoEstudioId = selectorCampo.value;
    const examenId = selectorExamen.value;

    if (!campoEstudioId || !examenId) {
        return;
    }

    const clave = campoEstudioId + ":" + examenId;
    const pendientes = cambiosPendientesConfiguracion.get(clave) || new Map();
    pendientes.set(seccion, etiqueta);
    cambiosPendientesConfiguracion.set(clave, pendientes);

    // Si el estado todavía se está consultando, conservar el cambio del usuario.
    // Se procesará en cuanto termine la carga y se confirme el estado del examen.
    if (
        !examenEstadoCargado ||
        examenEstadoCargado.campoEstudioId !== campoEstudioId ||
        examenEstadoCargado.examenId !== examenId
    ) {
        cambiosPendientesBorrador.add(clave);
        return;
    }

    cambiosPendientesBorrador.delete(clave);

    if (estadoServidorConfirmado === "borrador") {
        return;
    }
    if (estadoServidorConfirmado !== "publicado") {
        return;
    }

    if (solicitudesBorrador.has(clave)) {
        return solicitudesBorrador.get(clave);
    }

    selectorEstadoExamen.value = "borrador";
    indicadorBorrador.hidden = false;
    estadoEstadoExamen.classList.remove("estado-guardado");
    estadoEstadoExamen.classList.add("estado-pendiente");
    estadoEstadoExamen.textContent = "Cambio detectado. Marcando el examen como borrador...";

    const solicitud = (async () => {
        try {
            const token = await obtenerToken();

            const respuesta = await fetch(
                `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/estado`,
                {
                    method: "PATCH",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ estado: "borrador" })
                }
            );

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "No se pudo confirmar el estado borrador.");
            }

            if (
                selectorCampo.value === campoEstudioId &&
                selectorExamen.value === examenId &&
                examenEstadoCargado?.campoEstudioId === campoEstudioId &&
                examenEstadoCargado?.examenId === examenId
            ) {
                estadoServidorConfirmado = datos.estado || "borrador";
                selectorEstadoExamen.value = estadoServidorConfirmado;
                indicadorBorrador.hidden = estadoServidorConfirmado !== "borrador";
                estadoEstadoExamen.classList.remove("estado-pendiente");
                estadoEstadoExamen.classList.add("estado-guardado");
                estadoEstadoExamen.textContent = "El examen pasó automáticamente a borrador.";
            }
        } catch (error) {

            if (
                selectorCampo.value === campoEstudioId &&
                selectorExamen.value === examenId
            ) {
                selectorEstadoExamen.value = estadoServidorConfirmado;
                indicadorBorrador.hidden = estadoServidorConfirmado !== "borrador";
                estadoEstadoExamen.classList.remove("estado-guardado");
                estadoEstadoExamen.classList.add("estado-pendiente");
                estadoEstadoExamen.textContent =
                    "No se pudo confirmar el borrador en el servidor: " + error.message;
            }
        } finally {
            solicitudesBorrador.delete(clave);
        }
    })();

    solicitudesBorrador.set(clave, solicitud);
    return solicitud;
}

function limpiarErroresPublicacion() {
    erroresPublicacion.replaceChildren();
    erroresPublicacion.hidden = true;
}

function mostrarErroresPublicacion(errores) {
    erroresPublicacion.replaceChildren();

    for (const error of errores) {
        const elemento = document.createElement("li");
        elemento.textContent = String(error);
        erroresPublicacion.appendChild(elemento);
    }

    erroresPublicacion.hidden = errores.length === 0;
}

const motorTiempoAleatorizacion = crearMotorTiempoAleatorizacion({
    selectorCampo,
    selectorExamen,
    obtenerToken,
    API,
    alDetectarCambio: marcarExamenBorrador
});
async function cargarDisponibilidad() {
    const campoEstudioId = selectorCampo.value;
    const examenId = selectorExamen.value;
    motorTiempoAleatorizacion.limpiar();
    estadoServidorConfirmado = null;
    examenEstadoCargado = null;

    estadoEstadoExamen.textContent = '';
    indicadorBorrador.hidden = true;
    limpiarErroresPublicacion();

    if (!campoEstudioId || !examenId) {
        return;
    }

    try {
        const token = await obtenerToken();

        const respuesta = await fetch(
            `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion`,
            {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || "No se pudo consultar la disponibilidad.");
        }

        // Ignorar respuestas tardías si el usuario ya seleccionó otro examen.
        if (
            selectorCampo.value !== campoEstudioId ||
            selectorExamen.value !== examenId
        ) {
            return;
        }

        estadoServidorConfirmado = datos.estado || "borrador";
        examenEstadoCargado = { campoEstudioId, examenId };
        selectorEstadoExamen.value = estadoServidorConfirmado;
        indicadorBorrador.hidden = selectorEstadoExamen.value !== "borrador";
        limpiarErroresPublicacion();

        motorTiempoAleatorizacion.cargar(datos.configuracion);

        // Si hubo una edición mientras se consultaba el estado, procesarla ahora.
        const clave = campoEstudioId + ":" + examenId;
        if (cambiosPendientesBorrador.has(clave)) {
            cambiosPendientesBorrador.delete(clave);
            if (estadoServidorConfirmado === "publicado") {
                void marcarExamenBorrador();
            }
        }

    } catch (error) {
        console.error("Error al consultar la disponibilidad:", error);
        motorTiempoAleatorizacion.mostrarError(error.message);
    }
}

selectorExamen.addEventListener("change", cargarDisponibilidad);
botonGuardarEstadoExamen.addEventListener("click", async () => {
    const campoEstudioId = selectorCampo.value;
    const examenId = selectorExamen.value;
    const estado = selectorEstadoExamen.value;

    if (!campoEstudioId || !examenId) {
        estadoEstadoExamen.classList.remove("estado-guardado");
        estadoEstadoExamen.classList.add("estado-pendiente");
        estadoEstadoExamen.textContent = "Primero selecciona un campo de estudio y un examen.";
        return;
    }

    if (!["borrador", "publicado"].includes(estado)) {
        estadoEstadoExamen.classList.remove("estado-guardado");
        estadoEstadoExamen.classList.add("estado-pendiente");
        estadoEstadoExamen.textContent = "El estado seleccionado no es valido.";
        return;
    }

    const cambiosPendientes = obtenerCambiosPendientesActuales();
    if (estado === "publicado" && cambiosPendientes.length > 0) {
        estadoEstadoExamen.classList.remove("estado-guardado");
        estadoEstadoExamen.classList.add("estado-pendiente");
        estadoEstadoExamen.textContent =
            "No se puede publicar el examen porque hay parámetros sin guardar.";
        selectorEstadoExamen.value = estadoServidorConfirmado || "borrador";
        indicadorBorrador.hidden = selectorEstadoExamen.value !== "borrador";
        mostrarErroresPublicacion(cambiosPendientes);
        return;
    }

    botonGuardarEstadoExamen.disabled = true;
    estadoEstadoExamen.classList.remove("estado-guardado", "estado-pendiente");
    estadoEstadoExamen.textContent = "Guardando...";

    try {
        const token = await obtenerToken();

        const respuesta = await fetch(
            `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/estado`,
            {
                method: "PATCH",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    estado,
                    cambiosPendientes
                })
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            const error = new Error(datos.error || "No se pudo guardar el estado del examen.");
            error.errores = Array.isArray(datos.errores) ? datos.errores : [];
            error.cambiosPendientes = Array.isArray(datos.cambiosPendientes)
                ? datos.cambiosPendientes
                : [];
            throw error;
        }

        estadoServidorConfirmado = datos.estado || estado;
        examenEstadoCargado = { campoEstudioId, examenId };
        selectorEstadoExamen.value = estadoServidorConfirmado;
        indicadorBorrador.hidden = selectorEstadoExamen.value !== "borrador";
        limpiarErroresPublicacion();
        estadoEstadoExamen.classList.remove("estado-pendiente");
        estadoEstadoExamen.classList.add("estado-guardado");
        estadoEstadoExamen.textContent = datos.mensaje || "Estado guardado correctamente.";

    } catch (error) {
        console.error("Error al guardar el estado del examen:", error);
        estadoEstadoExamen.classList.remove("estado-guardado");
        estadoEstadoExamen.classList.add("estado-pendiente");
        estadoEstadoExamen.textContent = "Error al guardar: " + error.message;
        if (error.cambiosPendientes?.length) {
            selectorEstadoExamen.value = estadoServidorConfirmado || "borrador";
            indicadorBorrador.hidden = selectorEstadoExamen.value !== "borrador";
        }
        mostrarErroresPublicacion(
            error.cambiosPendientes?.length
                ? error.cambiosPendientes
                : error.errores || []
        );
    } finally {
        botonGuardarEstadoExamen.disabled = false;
    }
});

document.addEventListener("examen-configuracion-guardada", (evento) => {
    const {
        campoEstudioId,
        examenId,
        estado = "borrador",
        cambioConfiguracion = false,
        seccion
    } = evento.detail || {};

    if (
        campoEstudioId !== selectorCampo.value ||
        examenId !== selectorExamen.value
    ) {
        return;
    }

    const clave = campoEstudioId + ":" + examenId;
    if (seccion) {
        const pendientes = cambiosPendientesConfiguracion.get(clave);
        pendientes?.delete(seccion);
        if (pendientes?.size === 0) {
            cambiosPendientesConfiguracion.delete(clave);
        }
    }

    estadoServidorConfirmado = estado;
    examenEstadoCargado = { campoEstudioId, examenId };
    selectorEstadoExamen.value = estado;
    indicadorBorrador.hidden = estado !== "borrador";
    limpiarErroresPublicacion();
    estadoEstadoExamen.classList.remove("estado-pendiente");
    estadoEstadoExamen.classList.add("estado-guardado");
    estadoEstadoExamen.textContent = cambioConfiguracion
        ? "Configuración guardada. El examen quedó en estado borrador."
        : "Configuración guardada sin cambios en el estado del examen.";
});

cargarCamposEstudio();
// INICIO: CARGA Y VISUALIZACION DE PREGUNTAS


function actualizarVisualizacionPuntuacion() {
    const modalidad = document.querySelector(
        'input[name="modalidadPuntuacion"]:checked'
    )?.value || "uniforme";

    const valorUniforme = document.getElementById("valor-pregunta")?.value || "";

    document.querySelectorAll(".puntuacion-pregunta").forEach((bloque) => {
        const textoPuntuacion = bloque.querySelector(".puntuacion-valor-uniforme");

        if (!textoPuntuacion) return;

        if (modalidad === "uniforme") {
            textoPuntuacion.textContent = valorUniforme
                ? `${valorUniforme} puntos`
                : "Sin asignar";
        } else {
            textoPuntuacion.textContent = "Consultar valor en la sección 4";
        }
    });
}

document.querySelectorAll('input[name="modalidadPuntuacion"]').forEach((opcion) => {
    opcion.addEventListener("change", actualizarVisualizacionPuntuacion);
});

document.getElementById("valor-pregunta")?.addEventListener(
    "input",
    actualizarVisualizacionPuntuacion
);

// FIN: CARGA Y VISUALIZACION DE PREGUNTAS


// INICIO: CONFIGURACION DE PUNTUACION

let motorPuntuacion;

const motorSeleccionPreguntas = crearMotorSeleccionPreguntas({
    selectorCampo,
    selectorExamen,
    obtenerToken,
    API,
    alDetectarCambio: marcarExamenBorrador,
    alCargarPreguntas: () => motorPuntuacion?.renderizarValoresIndividuales(),
    actualizarVisualizacionPuntuacion
});

motorPuntuacion = crearMotorPuntuacion({
    selectorCampo,
    selectorExamen,
    obtenerToken,
    API,
    alDetectarCambio: marcarExamenBorrador,
    obtenerPreguntasDisponibles: () => motorSeleccionPreguntas.getPreguntasDisponibles(),
    mostrarInformacionPregunta: (contenedor, pregunta) =>
        motorSeleccionPreguntas.mostrarInformacionPregunta(contenedor, pregunta),
    actualizarVisualizacionPuntuacion
});

// FIN: CONFIGURACION DE PUNTUACION

