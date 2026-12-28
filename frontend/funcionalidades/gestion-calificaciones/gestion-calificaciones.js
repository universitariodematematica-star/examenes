import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE as API_SERVIDOR } from "../../configuracion/api.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { extraerIdentificadoresDesdeFotografia } from "./motor-lectura-qr.js";
import { renderizarFilaPregunta } from "./motor-renderizado-detalle.js";
import { consolidarFilasPorEstudiante } from "./motor-consolidacion-estudiantes.js";
import { renderizarResultados as renderizarResultadosModulo } from "./motor-renderizado-resultados.js";
const API_BASE = API_SERVIDOR;
const API_EXAMENES = API_BASE + "/api/docente/examenes";
const API_CALIFICACIONES = API_BASE + "/api/docente/calificaciones";

const campoSelect = document.getElementById("campo-estudio");
const examenSelect = document.getElementById("examen");
const botonConsultar = document.getElementById("btn-consultar");
const botonLimpiar = document.getElementById("btn-limpiar");
const mensajeFiltros = document.getElementById("mensaje-filtros");
const estadoResultados = document.getElementById("estado-resultados");
const contenedorTabla = document.getElementById("contenedor-tabla");
const cuerpoResultados = document.getElementById("cuerpo-resultados");
const resumenResultados = document.getElementById("resumen-resultados");
const detalleIntento = document.getElementById("detalle-intento");
const resumenIntento = document.getElementById("resumen-intento");
const cuerpoDetalle = document.getElementById("cuerpo-detalle");
const cicloBusquedaInput = document.getElementById("id-ciclo-busqueda");
const intentoBusquedaInput = document.getElementById("id-intento-busqueda");
const botonBuscarIntento = document.getElementById("btn-buscar-intento");
const mensajeBusquedaIntento = document.getElementById("mensaje-busqueda-intento");
const resultadoBusquedaIntento = document.getElementById("resultado-busqueda-intento");
const fotografiaIntentoQRInput = document.getElementById("fotografia-intento-qr");
const botonCargarFotografiaQR = document.getElementById("btn-cargar-fotografia-qr");
const mensajeLecturaQR = document.getElementById("mensaje-lectura-qr");

let usuarioActual = null;
let ciclosActuales = [];

function esperarSesion() {
    return new Promise((resolve, reject) => {
        const cancelar = onAuthStateChanged(auth, (usuario) => {
            cancelar();
            resolve(usuario);
        }, reject);
    });
}

async function solicitar(url, opciones = {}) {
    if (!usuarioActual) {
        throw new Error("No hay una sesión docente activa.");
    }
    const token = await usuarioActual.getIdToken();
    const metodo = (opciones.method || "GET").toUpperCase();
    const headers = {
        Authorization: "Bearer " + token,
        ...(opciones.headers || {})
    };
    if (opciones.body !== undefined && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }
    const respuesta = await fetch(url, {
        method: metodo,
        headers,
        body: opciones.body
    });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
        if (respuesta.status === 401 || respuesta.status === 403) {
            throw new Error("La sesión no tiene autorización docente para consultar esta información.");
        }
        throw new Error(datos.error || "Error del servidor. HTTP " + respuesta.status + ".");
    }
    return datos;
}

function escapar(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function mostrarMensaje(texto, tipo = "") {
    mensajeFiltros.textContent = texto;
    mensajeFiltros.className = "mensaje" + (tipo ? " mensaje--" + tipo : "");
}

function formatoNumero(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero.toLocaleString("es-EC", { maximumFractionDigits: 2 }) : "—";
}

function formatoFecha(valor) {
    if (!valor) return "—";
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleString("es-EC");
}

function resolverOpcionLegible(token, mapaOpciones) {
    const clave = String(token ?? "");
    if (mapaOpciones.has(clave)) {
        const textoOp = mapaOpciones.get(clave);
        return textoOp ? textoOp : clave;
    }
    return clave;
}

function textoRespuesta(valor, opciones = []) {
    if (valor === undefined || valor === null || valor === "") return "No hubo respuesta";
    const mapaOpciones = new Map();
    if (Array.isArray(opciones)) {
        opciones.forEach(op => {
            if (op && typeof op === "object") {
                const id = String(op.id ?? "");
                const texto = String(op.texto ?? "").trim();
                if (id) mapaOpciones.set(id, texto || id);
            }
        });
    }
    if (Array.isArray(valor)) {
        return valor.map(item => {
            if (item && typeof item === "object") {
                const posibleId = item.id ?? item.opcionId ?? item.valor ?? null;
                if (posibleId !== null && mapaOpciones.has(String(posibleId))) {
                    return mapaOpciones.get(String(posibleId));
                }
                return JSON.stringify(item);
            }
            return resolverOpcionLegible(item, mapaOpciones);
        }).join(", ");
    }
    if (typeof valor === "object") {
        const posibleId = valor.id ?? valor.opcionId ?? valor.valor ?? null;
        if (posibleId !== null && mapaOpciones.has(String(posibleId))) {
            return mapaOpciones.get(String(posibleId));
        }
        return JSON.stringify(valor);
    }
    return resolverOpcionLegible(valor, mapaOpciones);
}

function obtenerNombreExamenSeleccionado() {
    const opcion = examenSelect.options[examenSelect.selectedIndex];
    if (!opcion || !opcion.value) return "Examen";
    return opcion.textContent.replace(/\s*\([^)]*\)\s*$/, "").trim() || opcion.textContent.trim();
}

function obtenerNombreEstudianteCiclo(ciclo) {
    const armado = [ciclo.nombreEstudiante, ciclo.apellidoEstudiante].filter(Boolean).join(" ").trim();
    return armado || ciclo.nombreCompleto || ciclo.estudianteUid || "Estudiante";
}



async function cargarCampos() {
    campoSelect.disabled = true;
    campoSelect.innerHTML = "<option value=\"\">Cargando campos de estudio...</option>";
    try {
        const datos = await solicitar(API_EXAMENES + "/campos-estudio");
        if (!Array.isArray(datos.campos)) throw new Error("La respuesta de campos de estudio no es válida.");
        campoSelect.innerHTML = "<option value=\"\">Selecciona un campo de estudio</option>";
        datos.campos.forEach(campo => {
            const opcion = document.createElement("option");
            opcion.value = campo.id;
            opcion.textContent = campo.nombre;
            campoSelect.appendChild(opcion);
        });
        campoSelect.disabled = false;
        if (datos.campos.length === 0) mostrarMensaje("No hay campos de estudio disponibles.");
    } catch (error) {
        campoSelect.innerHTML = "<option value=\"\">No se pudieron cargar los campos</option>";
        mostrarMensaje(error.message, "error");
    }
}

async function cargarExamenes() {
    const campoId = campoSelect.value;
    examenSelect.disabled = true;
    botonConsultar.disabled = true;
    examenSelect.innerHTML = "<option value=\"\">Cargando exámenes...</option>";
    limpiarResultados();
    if (!campoId) {
        examenSelect.innerHTML = "<option value=\"\">Selecciona primero un campo</option>";
        return;
    }
    try {
        const datos = await solicitar(API_EXAMENES + "/campos-estudio/" + encodeURIComponent(campoId) + "/examenes");
        if (!Array.isArray(datos.examenes)) throw new Error("La respuesta de exámenes no es válida.");
        examenSelect.innerHTML = "<option value=\"\">Selecciona un examen</option>";
        datos.examenes.forEach(examen => {
            const opcion = document.createElement("option");
            opcion.value = examen.id;
            opcion.textContent = examen.nombre + (examen.estado ? " (" + examen.estado + ")" : "");
            examenSelect.appendChild(opcion);
        });
        examenSelect.disabled = false;
        if (datos.examenes.length === 0) mostrarMensaje("Este campo de estudio no tiene exámenes.");
    } catch (error) {
        examenSelect.innerHTML = "<option value=\"\">No se pudieron cargar los exámenes</option>";
        mostrarMensaje(error.message, "error");
    }
}

function limpiarResultados() {
    ciclosActuales = [];
    cuerpoResultados.innerHTML = "";
    cuerpoDetalle.innerHTML = "";
    resumenIntento.innerHTML = "";
    detalleIntento.hidden = true;
    detalleIntento.open = false;
    contenedorTabla.hidden = true;
    resumenResultados.hidden = true;
    resumenResultados.open = false;
    estadoResultados.hidden = false;
    estadoResultados.innerHTML = "<p>Selecciona un campo de estudio y un examen para consultar los resultados.</p>";
}

function estadoCalificacion(calificacion) {
    if (!calificacion) return { texto: "Sin calificación", clase: "" };
    const resumen = calificacion.resumen || {};
    const estadoCorreccion = resumen.estadoCorreccion;
    const puntuacionPendiente = Number(
        resumen.puntuacionPendiente ?? resumen.puntuacionManualPendiente ?? 0
    ) || 0;

    if (
        puntuacionPendiente > 0 ||
        estadoCorreccion === "pendiente" ||
        (resumen.requiereCorreccionManual === true && estadoCorreccion !== "completada")
    ) {
        return { texto: "Corrección manual pendiente", clase: " estado-etiqueta--pendiente" };
    }
    if (Number(resumen.puntuacionManualMaxima || 0) > 0) {
        return { texto: "Corrección manual completada", clase: " estado-etiqueta--completada" };
    }
    return { texto: "Corrección automática completa", clase: " estado-etiqueta--provisional" };
}



function renderizarResultados() {
    renderizarResultadosModulo(ciclosActuales, {
        consolidarFilasPorEstudiante,
        estadoCalificacion,
        formatoNumero,
        escapar,
        totalEstudiantes: document.getElementById("total-estudiantes"),
        totalIntentos: document.getElementById("total-intentos"),
        totalPendientes: document.getElementById("total-pendientes"),
        resumenResultados,
        contenedorTabla,
        estadoResultados,
        cuerpoResultados
    });
    resumenResultados.open = !resumenResultados.hidden;
}
async function consultarCalificaciones() {
    const campoId = campoSelect.value;
    const examenId = examenSelect.value;
    if (!campoId || !examenId) {
        mostrarMensaje("Selecciona un campo de estudio y un examen.", "error");
        return;
    }
    botonConsultar.disabled = true;
    mostrarMensaje("Consultando calificaciones...");
    limpiarResultados();
    estadoResultados.hidden = false;
    estadoResultados.innerHTML = "<p>Consultando resultados en el servidor...</p>";
    try {
        const parametros = new URLSearchParams({
            campoEstudioId: campoId,
            examenId: examenId
        });
        const datos = await solicitar(API_CALIFICACIONES + "?" + parametros.toString());
        if (!Array.isArray(datos.ciclos)) throw new Error("La respuesta del servidor no contiene una lista válida de ciclos.");
        ciclosActuales = datos.ciclos.map(ciclo => ({ ...ciclo, intentos: Array.isArray(ciclo.intentos) ? ciclo.intentos : [] }));
        mostrarMensaje("Consulta completada. " + consolidarFilasPorEstudiante(ciclosActuales).length + " estudiantes encontrados.", "exito");
        renderizarResultados();
    } catch (error) {
        estadoResultados.hidden = false;
        estadoResultados.innerHTML = "<p>" + escapar(error.message) + "</p>";
        mostrarMensaje(error.message, "error");
    } finally {
        botonConsultar.disabled = !(campoSelect.value && examenSelect.value);
    }
}

async function procesarFotografiaQR() {
    const archivo = fotografiaIntentoQRInput.files?.[0];

    if (!archivo) {
        return;
    }

    botonCargarFotografiaQR.disabled = true;
    mensajeLecturaQR.textContent = "Leyendo el código QR de la fotografía...";
    mensajeLecturaQR.className = "mensaje";
    resultadoBusquedaIntento.hidden = true;

    try {
        const identificadores = await extraerIdentificadoresDesdeFotografia(archivo);

        cicloBusquedaInput.value = identificadores.cicloId;
        intentoBusquedaInput.value = identificadores.intentoId;

        mensajeLecturaQR.textContent = "QR reconocido. Consultando automáticamente el intento...";
        mensajeLecturaQR.className = "mensaje mensaje--exito";

        await buscarIntento();

        if (
            !resultadoBusquedaIntento.hidden &&
            mensajeBusquedaIntento.classList.contains("mensaje--exito")
        ) {
            mensajeLecturaQR.textContent = "Fotografía leída correctamente. Intento localizado.";
            mensajeLecturaQR.className = "mensaje mensaje--exito";
        } else {
            mensajeLecturaQR.textContent = "El QR se leyó correctamente, pero el intento no pudo localizarse. Revisa el mensaje del resultado de búsqueda.";
            mensajeLecturaQR.className = "mensaje mensaje--error";
        }

    } catch (error) {
        console.error("Error al leer la fotografía del intento:", error);

        mensajeLecturaQR.textContent =
            error.message || "No se pudo leer el código QR de la fotografía.";

        mensajeLecturaQR.className = "mensaje mensaje--error";

    } finally {
        botonCargarFotografiaQR.disabled = false;
        fotografiaIntentoQRInput.value = "";
    }
}

async function buscarIntento() {
    const cicloId = cicloBusquedaInput.value.trim();
    const intentoId = intentoBusquedaInput.value.trim();

    if (!cicloId || !intentoId) {
        mensajeBusquedaIntento.textContent = "Introduce el ID del ciclo y el ID del intento.";
        mensajeBusquedaIntento.className = "mensaje mensaje--error";
        resultadoBusquedaIntento.hidden = true;
        return;
    }

    botonBuscarIntento.disabled = true;
    mensajeBusquedaIntento.textContent = "Buscando intento...";
    mensajeBusquedaIntento.className = "mensaje";
    resultadoBusquedaIntento.hidden = true;
    resultadoBusquedaIntento.innerHTML = "";

    try {
        const url = API_CALIFICACIONES +
            "/intentos/" + encodeURIComponent(cicloId) +
            "/" + encodeURIComponent(intentoId);

        const datos = await solicitar(url);

        const nombreEstudiante = [
            datos.nombreEstudiante,
            datos.apellidoEstudiante
        ].filter(Boolean).join(" ").trim() || "No disponible";

        const campos = [
            ["Estudiante", nombreEstudiante],
            ["Número de intento", datos.numeroIntento ?? "—"],
            ["ID del ciclo", datos.cicloId || cicloId],
            ["ID del intento", datos.intentoId || intentoId],
            ["Campo de estudio", datos.nombreCampoEstudio || "—"],
            ["Examen", datos.nombreExamen || "—"],
            ["Estado del intento", datos.estado || "—"],
            ["Estado del ciclo", datos.estadoCiclo || "—"]
        ];

        resultadoBusquedaIntento.innerHTML = campos.map(([etiqueta, valor]) =>
            "<div class=\"detalle__dato\"><span>" +
            escapar(etiqueta) +
            "</span><strong>" +
            escapar(valor) +
            "</strong></div>"
        ).join("");

        if (datos.estado === "en_curso") {
            const botonCerrar = document.createElement("button");
            botonCerrar.type = "button";
            botonCerrar.className = "boton boton--principal";
            botonCerrar.textContent = "Cerrar como perdido por desconexión";

            botonCerrar.addEventListener("click", () => {
                cerrarIntentoPerdidoConexion(
                    datos.cicloId || cicloId,
                    datos.intentoId || intentoId,
                    botonCerrar
                );
            });

            resultadoBusquedaIntento.appendChild(botonCerrar);
        }

        resultadoBusquedaIntento.hidden = false;
        mensajeBusquedaIntento.textContent = "Intento localizado correctamente.";
        mensajeBusquedaIntento.className = "mensaje mensaje--exito";

    } catch (error) {
        mensajeBusquedaIntento.textContent =
            error.message || "No se pudo localizar el intento.";
        mensajeBusquedaIntento.className = "mensaje mensaje--error";
    } finally {
        botonBuscarIntento.disabled = false;
    }
}

async function cerrarIntentoPerdidoConexion(cicloId, intentoId, boton) {
    const confirmar = window.confirm(
        "¿Confirmas cerrar este intento como perdido por desconexión? " +
        "Se registrará una calificación de cero."
    );

    if (!confirmar) return;

    boton.disabled = true;
    mensajeBusquedaIntento.textContent = "Registrando el cierre del intento...";
    mensajeBusquedaIntento.className = "mensaje";

    try {
        const url = API_CALIFICACIONES +
            "/intentos/" + encodeURIComponent(cicloId) +
            "/" + encodeURIComponent(intentoId) +
            "/perdido-conexion";

        await solicitar(url, { method: "POST" });

        mensajeBusquedaIntento.textContent =
            "Intento cerrado correctamente. Actualizando información...";
        mensajeBusquedaIntento.className = "mensaje mensaje--exito";

        await buscarIntento();

    } catch (error) {
        mensajeBusquedaIntento.textContent =
            error.message || "No se pudo cerrar el intento.";
        mensajeBusquedaIntento.className = "mensaje mensaje--error";
        boton.disabled = false;
    }
}
function abrirDetalle(cicloId, intentoId) {
    const ciclo = ciclosActuales.find(item => item.cicloId === cicloId);
    const intento = ciclo?.intentos.find(item => item.id === intentoId);
    if (!ciclo || !intento) return;
    const calificacion = intento.calificacion;
    const resumen = calificacion?.resumen || {};
    document.getElementById("subtitulo-detalle").textContent =
        (ciclo.apellidoEstudiante + " " + ciclo.nombreEstudiante).trim() + " · Intento " + (intento.numeroIntento ?? "—");
    const datos = [
        ["Estado del intento", intento.estado],
        ["Inicio", formatoFecha(intento.fechaHoraInicio)],
        ["Entrega", formatoFecha(intento.fechaHoraEntrega)],
        ["Puntuación máxima", formatoNumero(resumen.puntuacionMaxima)],
        ["Puntuación automática", formatoNumero(resumen.puntuacionAutomaticaObtenida)],
        ["Puntuación provisional", formatoNumero(resumen.puntuacionObtenidaProvisional)],
        ["Puntuación manual pendiente", formatoNumero(resumen.puntuacionManualPendiente)]
    ];
    resumenIntento.innerHTML = datos.map(([etiqueta, valor]) =>
        "<div class=\"detalle__dato\"><span>" + escapar(etiqueta) + "</span><strong>" + escapar(valor ?? "—") + "</strong></div>"
    ).join("");
    const preguntas = calificacion?.preguntas || [];
    cuerpoDetalle.innerHTML = preguntas.length ? preguntas.map((pregunta, indice) =>
        renderizarFilaPregunta(pregunta, indice, cicloId, intentoId, {
            escapar,
            formatoNumero,
            textoRespuesta
        })
    ).join("") : "<tr><td colspan=\"4\">Este intento todavía no tiene un resultado de calificación disponible.</td></tr>";
    detalleIntento.hidden = false;
    detalleIntento.open = true;
    detalleIntento.scrollIntoView({ behavior: "smooth", block: "start" });
}

cuerpoDetalle.addEventListener("click", async evento => {
    const botonMax = evento.target.closest("button.boton-max-manual");
    if (botonMax) {
        const box = botonMax.closest(".correccion-manual-box");
        const input = box?.querySelector("input.input-puntaje-manual");
        if (input) input.value = botonMax.dataset.max || "0";
        return;
    }

    const botonGuardar = evento.target.closest("button.boton-guardar-manual");
    if (!botonGuardar) return;

    const cicloId = botonGuardar.dataset.cicloId;
    const intentoId = botonGuardar.dataset.intentoId;
    const preguntaId = botonGuardar.dataset.preguntaId;
    const box = botonGuardar.closest(".correccion-manual-box");
    const input = box?.querySelector("input.input-puntaje-manual");
    if (!input) return;

    const puntaje = Number(input.value);
    if (!Number.isFinite(puntaje) || puntaje < 0) {
        mostrarMensaje("Ingresa una puntuación válida mayor o igual a 0.", "error");
        return;
    }

    botonGuardar.disabled = true;
    try {
        const resp = await solicitar(API_CALIFICACIONES + "/correccion-manual", {
            method: "POST",
            body: JSON.stringify({ cicloId, intentoId, preguntaId, puntaje })
        });

        const ciclo = ciclosActuales.find(c => c.cicloId === cicloId);
        const intento = ciclo?.intentos.find(i => i.id === intentoId);
        if (intento && resp?.calificacion) {
            intento.calificacion = resp.calificacion;
        }

        renderizarResultados();
        abrirDetalle(cicloId, intentoId);
        mostrarMensaje("Corrección manual guardada y calificación actualizada.");
    } catch (error) {
        mostrarMensaje(error.message || "No se pudo guardar la corrección manual.", "error");
        botonGuardar.disabled = false;
    }
});

botonBuscarIntento.addEventListener("click", buscarIntento);

botonCargarFotografiaQR.addEventListener("click", () => {
    fotografiaIntentoQRInput.click();
});

fotografiaIntentoQRInput.addEventListener("change", procesarFotografiaQR);
campoSelect.addEventListener("change", cargarExamenes);
examenSelect.addEventListener("change", () => {
    botonConsultar.disabled = !(campoSelect.value && examenSelect.value);
    limpiarResultados();
});
botonConsultar.addEventListener("click", consultarCalificaciones);
botonLimpiar.addEventListener("click", () => {
    campoSelect.value = "";
    examenSelect.innerHTML = "<option value=\"\">Selecciona primero un campo</option>";
    examenSelect.disabled = true;
    botonConsultar.disabled = true;
    limpiarResultados();
    mostrarMensaje("");
});
cuerpoResultados.addEventListener("click", evento => {
    const boton = evento.target.closest("button[data-ciclo-id][data-intento-id]");
    if (boton) abrirDetalle(boton.dataset.cicloId, boton.dataset.intentoId);
});

async function iniciar() {
    try {
        usuarioActual = await esperarSesion();
        if (!usuarioActual) throw new Error("Debes iniciar sesión como docente para consultar las calificaciones.");
        await cargarCampos();
    } catch (error) {
        campoSelect.disabled = true;
        mostrarMensaje(error.message, "error");
        estadoResultados.innerHTML = "<p>" + escapar(error.message) + "</p>";
    }
}

iniciar();








