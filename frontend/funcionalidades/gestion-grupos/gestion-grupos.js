import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../configuracion/api.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { crearMotorVistaGrupos } from "./motores/motor-vista-grupos.js";
import { crearMotorCreacionGrupos } from "./motores/motor-creacion-grupos.js";
import { crearMotorAsignacionesGrupos } from "./motores/motor-asignaciones-grupos.js";
import { crearMotorConsultaGrupos } from "./motores/motor-consulta-grupos.js";

const formulario = document.getElementById("formulario-grupo");
const campoNombre = document.getElementById("nombre-grupo");
const selectorGrupos = document.getElementById("selector-grupos");
const mensajeSelector = document.getElementById("mensaje-selector-grupos");
const cuerpoTabla = document.getElementById("tabla-integrantes");
const descripcionIntegrantes = document.getElementById("descripcion-integrantes");
const controlesConsulta = document.getElementById("controles-consulta");
const botonAsignarEstudiantes = document.getElementById("boton-asignar-estudiantes");
const controlesAsignacion = document.getElementById("controles-asignacion");
const encabezadoSeleccion = document.getElementById("encabezado-seleccion");
const tituloIntegrantes = document.getElementById("titulo-integrantes");
const contadorSeleccionados = document.getElementById("contador-seleccionados");
const botonConfirmar = document.getElementById("boton-confirmar-asignacion");

const API_GRUPOS = API_BASE + "/api/docente/grupos";
const API_ESTUDIANTES = API_BASE + "/api/docente/estudiantes";

let usuarioActual = null;
let gruposDisponibles = [];
let integrantesActuales = new Set();
let estudiantesRegistrados = [];
let modoAsignacion = false;
let numeroConsulta = 0;

let motorConsultaGrupos = null;
const motorCreacionGrupos = crearMotorCreacionGrupos({
    formulario,
    campoNombre,
    API_GRUPOS,
    realizarPeticion,
    cargarGrupos,
    mostrarMensaje
});

const { crearGrupo } = motorCreacionGrupos;
const motorVistaGrupos = crearMotorVistaGrupos({
    selectorGrupos,
    cuerpoTabla,
    encabezadoSeleccion,
    contadorSeleccionados,
    botonConfirmar,
    obtenerModoAsignacion: () => modoAsignacion,
    obtenerIntegrantesActuales: () => integrantesActuales
});

const {
    mostrarMensajeTabla,
    cargarSelector,
    obtenerSeleccionados,
    actualizarSeleccion,
    mostrarIntegrantes,
    mostrarEstudiantes
} = motorVistaGrupos;
motorConsultaGrupos = crearMotorConsultaGrupos({
    selectorGrupos,
    mensajeSelector,
    descripcionIntegrantes,
    botonConfirmar,
    API_GRUPOS,
    API_ESTUDIANTES,
    realizarPeticion,
    obtenerGruposDisponibles: () => gruposDisponibles,
    establecerGruposDisponibles: (valor) => { gruposDisponibles = valor; },
    obtenerIntegrantesActuales: () => integrantesActuales,
    establecerIntegrantesActuales: (valor) => { integrantesActuales = valor; },
    obtenerEstudiantesRegistrados: () => estudiantesRegistrados,
    establecerEstudiantesRegistrados: (valor) => { estudiantesRegistrados = valor; },
    incrementarNumeroConsulta: () => ++numeroConsulta,
    obtenerNumeroConsulta: () => numeroConsulta,
    cargarSelector,
    entrarModoConsulta,
    entrarModoAsignacion,
    mostrarMensajeTabla,
    mostrarIntegrantes
});
const motorAsignacionesGrupos = crearMotorAsignacionesGrupos({
    selectorGrupos,
    botonConfirmar,
    obtenerModoAsignacion: () => modoAsignacion,
    obtenerIntegrantesActuales: () => integrantesActuales,
    obtenerSeleccionados,
    realizarPeticion,
    API_GRUPOS,
    consultarIntegrantes,
    mostrarMensaje,
    actualizarSeleccion
});

const { confirmarAsignacion } = motorAsignacionesGrupos;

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

function mostrarMensaje(mensaje, tipo = "info", ubicacion = "formulario") {
    let elemento = document.getElementById("mensaje-grupos");

    if (!elemento) {
        elemento = document.createElement("p");
        elemento.id = "mensaje-grupos";
        elemento.setAttribute("role", "status");
    }

    const referencia = ubicacion === "asignacion"
        ? document.getElementById("controles-asignacion")
        : formulario;

    referencia.insertAdjacentElement("afterend", elemento);

    elemento.textContent = mensaje;
    elemento.dataset.tipo = tipo;
}

async function realizarPeticion(url, opciones = {}) {
    const token = await usuarioActual.getIdToken();

    const respuesta = await fetch(url, {
        ...opciones,
        headers: {
            ...opciones.headers,
            Authorization: `Bearer ${token}`
        }
    });

    const resultado = await respuesta.json().catch(() => ({}));

    if (!respuesta.ok) {
        throw new Error(
            resultado.error || `No se pudo completar la operación. HTTP ${respuesta.status}.`
        );
    }

    return resultado;
}

function entrarModoConsulta() {
    modoAsignacion = false;

    controlesConsulta.hidden = false;
    controlesAsignacion.hidden = true;
    encabezadoSeleccion.hidden = true;

    tituloIntegrantes.textContent = "Integrantes del grupo";
}

function entrarModoAsignacion() {
    if (!selectorGrupos.value) {
        return;
    }

    modoAsignacion = true;

    controlesConsulta.hidden = true;
    controlesAsignacion.hidden = false;
    encabezadoSeleccion.hidden = false;

    tituloIntegrantes.textContent = "Asignar estudiantes al grupo";

    mostrarEstudiantes(estudiantesRegistrados);
}

async function consultarIntegrantes(grupoId, modoFinal = "consulta") {
    if (!motorConsultaGrupos) {
        throw new Error("El motor de consulta de grupos no está inicializado.");
    }

    return motorConsultaGrupos.consultarIntegrantes(grupoId, modoFinal);
}

async function cargarGrupos(grupoSeleccionado = "") {
    if (!motorConsultaGrupos) {
        throw new Error("El motor de consulta de grupos no está inicializado.");
    }

    return motorConsultaGrupos.cargarGrupos(grupoSeleccionado);
}
async function iniciarModulo() {
    try {
        usuarioActual = await esperarSesion();

        if (!usuarioActual) {
            mostrarMensaje(
                "Debes iniciar sesión para administrar los grupos.",
                "error"
            );

            formulario.querySelector('button[type="submit"]').disabled = true;
            selectorGrupos.disabled = true;
            controlesConsulta.hidden = true;
            encabezadoSeleccion.hidden = true;
            controlesAsignacion.hidden = true;

            return;
        }

        await cargarGrupos();

    } catch (error) {
        console.error("Error al iniciar administración de grupos:", error);

        mostrarMensaje(
            "No se pudo iniciar el módulo de administración de grupos.",
            "error"
        );
    }
}

formulario.addEventListener("submit", crearGrupo);

selectorGrupos.addEventListener("change", () => {
    consultarIntegrantes(selectorGrupos.value);
});

botonAsignarEstudiantes.addEventListener("click", entrarModoAsignacion);

botonConfirmar.addEventListener("click", confirmarAsignacion);

iniciarModulo();

