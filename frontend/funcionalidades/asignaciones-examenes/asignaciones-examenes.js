import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../configuracion/api.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { crearMotorDestinatarios } from "./motor-destinatarios.js";
import { crearMotorCargaExamenes } from "./motor-carga-examenes.js";
import { crearMotorProcesamientoAsignaciones } from "./motor-procesamiento-asignaciones.js";
import { crearMotorHistorialAsignaciones } from "./motor-historial-asignaciones.js";

const API_EXAMENES = API_BASE + "/api/docente/examenes";
const API_GRUPOS = API_BASE + "/api/docente/grupos";
const API_ESTUDIANTES = API_BASE + "/api/docente/estudiantes";
const API_ASIGNACIONES = API_BASE + "/api/docente/asignaciones-examenes";

const elementos = {
    campoEstudio: document.getElementById("selector-campo-estudio"),
    examen: document.getElementById("selector-examen"),
    estadoExamen: document.getElementById("estado-examen"),
    fechaHoraInicio: document.getElementById("fecha-hora-inicio"),
    fechaHoraFin: document.getElementById("fecha-hora-fin"),

    buscarGrupo: document.getElementById("buscar-grupo"),
    listaGrupos: document.getElementById("lista-grupos"),
    totalGrupos: document.getElementById("total-grupos"),

    buscarEstudiante: document.getElementById("buscar-estudiante"),
    listaEstudiantes: document.getElementById("lista-estudiantes"),
    totalEstudiantes: document.getElementById("total-estudiantes"),

    contadorDestinatarios: document.getElementById("contador-destinatarios"),
    mensajeResumen: document.getElementById("mensaje-resumen"),
    vistaPrevia: document.getElementById("vista-previa-destinatarios"),
    limpiarSeleccion: document.getElementById("boton-limpiar-seleccion"),
    intentosPermitidos: document.getElementById("intentos-permitidos"),
    confirmarAsignacion: document.getElementById("boton-confirmar-asignacion"),
    mensajeAsignacion: document.getElementById("mensaje-asignacion"),
    resultadoAsignacion: document.getElementById("resultado-asignacion"),

    filtroCampo: document.getElementById("filtro-campo-estudio"),
    filtroExamen: document.getElementById("filtro-examen"),
    contenidoHistorial: document.getElementById("contenido-historial"),
    toggleHistorial: document.getElementById("boton-toggle-historial"),
    limpiarFiltros: document.getElementById("boton-limpiar-filtros"),
    mensajeHistorial: document.getElementById("mensaje-historial"),
    tablaHistorial: document.getElementById("tabla-historial"),
    informacionPaginacion: document.getElementById("informacion-paginacion"),
    botonMasHistorial: document.getElementById("boton-mas-historial"),

    modalIntegrantes: document.getElementById("modal-integrantes-asignacion"),
    listaIntegrantesAsignacion: document.getElementById("lista-integrantes-asignacion"),
    resumenIntegrantesAsignacion: document.getElementById("resumen-integrantes-asignacion"),
    cancelarModalIntegrantes: document.getElementById("cancelar-modal-integrantes"),
    aceptarModalIntegrantes: document.getElementById("aceptar-modal-integrantes")
};

let usuarioActual = null;

let motorDestinatarios = null;
let motorCargaExamenes = null;
let motorProcesamientoAsignaciones = null;
let motorHistorialAsignaciones = null;


let destinatariosSeleccionados = new Map();







function escaparHTML(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);
}

function mostrarMensaje(elemento, mensaje, tipo = "") {
    if (!elemento) return;

    elemento.textContent = mensaje;
    elemento.className = tipo ? `mensaje ${tipo}` : "mensaje";
    elemento.hidden = !mensaje;
}

function esperarSesion() {
    return new Promise((resolve, reject) => {
        const cancelar = onAuthStateChanged(
            auth,
            usuario => {
                cancelar();
                resolve(usuario);
            },
            error => {
                cancelar();
                reject(error);
            }
        );
    });
}

async function realizarPeticion(url, opciones = {}) {
    if (!usuarioActual) {
        throw new Error("No hay una sesión docente activa.");
    }

    const token = await usuarioActual.getIdToken();

    const respuesta = await fetch(url, {
        ...opciones,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...(opciones.headers || {})
        }
    });

    let resultado = {};

    try {
        resultado = await respuesta.json();
    } catch {
        resultado = {};
    }

    if (!respuesta.ok) {
        throw new Error(
            resultado.error ||
            resultado.mensaje ||
            `La solicitud no pudo completarse (HTTP ${respuesta.status}).`
        );
    }

    return resultado;
}

function actualizarSeleccion() {
    const cantidad = destinatariosSeleccionados.size;

    elementos.contadorDestinatarios.textContent =
        `${cantidad} destinatario${cantidad === 1 ? "" : "s"} seleccionado${cantidad === 1 ? "" : "s"}`;

    elementos.mensajeResumen.textContent = cantidad
        ? `Se asignará el examen a ${cantidad} destinatario${cantidad === 1 ? "" : "s"}.`
        : "Selecciona uno o varios grupos y/o estudiantes.";

    const inicio = new Date(elementos.fechaHoraInicio.value).getTime();
    const fin = new Date(elementos.fechaHoraFin.value).getTime();
    const fechasValidas = elementos.fechaHoraInicio.value &&
        elementos.fechaHoraFin.value &&
        Number.isFinite(inicio) && Number.isFinite(fin) && fin > inicio;

    const intentosValor = Number(elementos.intentosPermitidos?.value);
    const intentosValidos = Number.isInteger(intentosValor) && intentosValor >= 1;

    elementos.confirmarAsignacion.disabled =
        cantidad === 0 || cantidad > 100 || !elementos.examen.value || !fechasValidas || !intentosValidos;

    elementos.limpiarSeleccion.disabled = cantidad === 0;

    if (!cantidad) {
        elementos.vistaPrevia.innerHTML = "";
        return;
    }

    const nombres = [...destinatariosSeleccionados.values()];

    elementos.vistaPrevia.innerHTML = nombres.map(destinatario => `
        <span class="etiqueta-destinatario">
            ${escaparHTML(destinatario.nombre)}
            <small>${destinatario.tipo === "grupo" ? "Grupo" : "Estudiante"}</small>
        </span>
    `).join("");
}

function cargarHistorial(anexar = false) {
    return motorHistorialAsignaciones.cargarHistorial(anexar);
}
async function revocarAsignacion(asignacionId) {
    const confirmar = window.confirm(
        "¿Estás seguro de que deseas revocar esta asignación?\n\n" +
        "El registro permanecerá en el historial y el estudiante dejará de tener acceso mediante esta asignación."
    );

    if (!confirmar) return;

    try {
        await realizarPeticion(
            `${API_ASIGNACIONES}/${encodeURIComponent(asignacionId)}/revocar`,
            { method: "PATCH" }
        );

        mostrarMensaje(
            elementos.mensajeHistorial,
            "La asignación fue revocada correctamente.",
            "exito"
        );

        await cargarHistorial(false);
    } catch (error) {
        mostrarMensaje(
            elementos.mensajeHistorial,
            error.message,
            "error"
        );
    }
}

function registrarEventos() {
    elementos.campoEstudio.addEventListener(
        "change",
        motorCargaExamenes.cargarExamenesParaAsignacion
    );

    elementos.examen.addEventListener("change", actualizarSeleccion);
    elementos.fechaHoraInicio.addEventListener("input", actualizarSeleccion);
    elementos.fechaHoraFin.addEventListener("input", actualizarSeleccion);

    elementos.buscarGrupo.addEventListener("input", motorDestinatarios.renderizarGrupos);
    elementos.buscarEstudiante.addEventListener("input", motorDestinatarios.renderizarEstudiantes);

    elementos.listaGrupos.addEventListener("change", evento => {
        const control = evento.target.closest('input[type="checkbox"][data-tipo="grupo"]');
        if (!control) return;

        motorDestinatarios.cambiarSeleccion("grupo", control.dataset.id, control.checked);
    });

    elementos.listaEstudiantes.addEventListener("change", evento => {
        const control = evento.target.closest('input[type="checkbox"][data-tipo="estudiante"]');
        if (!control) return;

        motorDestinatarios.cambiarSeleccion("estudiante", control.dataset.id, control.checked);
    });

    elementos.limpiarSeleccion.addEventListener("click", motorDestinatarios.limpiarSeleccion);
    elementos.confirmarAsignacion.addEventListener("click", motorProcesamientoAsignaciones.confirmarAsignacion);
    elementos.listaIntegrantesAsignacion.addEventListener("change", evento => {
        if (evento.target.matches("input[type='checkbox']")) {
            motorProcesamientoAsignaciones.actualizarResumenModalIntegrantes();
        }
    });

    elementos.cancelarModalIntegrantes.addEventListener("click", () => {
        motorProcesamientoAsignaciones.cerrarModalIntegrantes(false);
    });

    elementos.aceptarModalIntegrantes.addEventListener("click", () => {
        motorProcesamientoAsignaciones.cerrarModalIntegrantes(true);
    });


    motorHistorialAsignaciones.registrarEventos();

    elementos.tablaHistorial.addEventListener("click", evento => {
        const boton = evento.target.closest("[data-revocar]");
        if (!boton) return;

        revocarAsignacion(boton.dataset.revocar);
    });
}

async function iniciarModulo() {
    const faltantes = Object.entries(elementos)
        .filter(([, elemento]) => !elemento)
        .map(([nombre]) => nombre);

    if (faltantes.length) {
        console.error(
            "Faltan elementos HTML requeridos para el módulo:",
            faltantes
        );
        return;
    }

    try {
        usuarioActual = await esperarSesion();

        if (!usuarioActual) {
            mostrarMensaje(
                elementos.mensajeAsignacion,
                "No hay una sesión docente activa. Inicia sesión nuevamente.",
                "error"
            );
            return;
        }

        motorDestinatarios = crearMotorDestinatarios({
            elementos,
            apiGrupos: API_GRUPOS,
            apiEstudiantes: API_ESTUDIANTES,
            realizarPeticion,
            escaparHTML,
            mostrarMensaje,
            destinatariosSeleccionados,
            actualizarSeleccion
        });
        motorCargaExamenes = crearMotorCargaExamenes({
            elementos,
            API_EXAMENES,
            realizarPeticion,
            mostrarMensaje
        });
        motorHistorialAsignaciones = crearMotorHistorialAsignaciones({
            elementos,
            API_ASIGNACIONES,
            realizarPeticion,
            mostrarMensaje,
            escaparHTML,
            motorCargaExamenes
        });

        motorProcesamientoAsignaciones = crearMotorProcesamientoAsignaciones({
            elementos,
            API_ASIGNACIONES,
            realizarPeticion,
            escaparHTML,
            mostrarMensaje,
            destinatariosSeleccionados,
            motorDestinatarios,
            motorCargaExamenes,
            actualizarSeleccion,
            cargarHistorial
        });

registrarEventos();

        await Promise.all([
            motorCargaExamenes.cargarCamposEstudio(),
            motorDestinatarios.cargarDestinatarios()
        ]);

        await motorCargaExamenes.cargarExamenesFiltro();
        await cargarHistorial(false);

        actualizarSeleccion();
    } catch (error) {
        console.error("Error al iniciar el módulo de asignaciones:", error);

        mostrarMensaje(
            elementos.mensajeAsignacion,
            error.message || "No se pudo inicializar el módulo.",
            "error"
        );
    }
}

iniciarModulo();
