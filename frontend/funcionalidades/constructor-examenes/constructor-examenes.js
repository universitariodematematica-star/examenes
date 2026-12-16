﻿import { separarPreguntas } from "./motores/normalizador-preguntas.js";
import { asignarIdentificadoresOpciones } from "./motores/generador-identificadores-opciones.js";
import { procesarCompletacionEscritura } from "./motores/motor-completacion-escritura.js";
import { procesarSeleccionUnica } from "./motores/motor-seleccion-unica.js";
import { procesarSeleccionMultiple } from "./motores/motor-seleccion-multiple.js";
import { procesarVerdaderoFalso } from "./motores/motor-verdadero-falso.js";
import { procesarRespuestaCorta } from "./motores/motor-respuesta-corta.js";
import { procesarDesarrollo } from "./motores/motor-desarrollo.js";
import { procesarCompletacionOpciones } from "./motores/motor-completacion-opciones.js";
import { procesarSeleccionSimpleInversa } from "./motores/motor-seleccion-simple-inversa.js";
import { inicializarSoporteTecnico } from "./soporte-tecnico.js";
import { inicializarValidacionAcademica } from "./validacion-academica.js";
import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../configuracion/api.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { prompts } from "./motores/motor-prompts.js";
import { crearRenderizadoresVistaPrevia } from "./motores/motor-vista-previa.js";
const URL_API_DOCENTE = API_BASE + "/api/docente/examenes";
const selectorTipo = document.getElementById("tipo-pregunta");
const modal = document.getElementById("modal-preguntas");
const campoCantidad = document.getElementById("cantidad-preguntas");
const botonCancelar = document.getElementById("cancelar-modal-preguntas");
const botonAceptar = document.getElementById("aceptar-modal-preguntas");

let tipoSeleccionado = "";

inicializarSoporteTecnico(prompts);
inicializarValidacionAcademica();

function abrirModal(tipo) {
    tipoSeleccionado = tipo;
    modal.classList.add("activo");
    modal.setAttribute("aria-hidden", "false");
    campoCantidad.focus();
    campoCantidad.select();
}

function cerrarModal() {
    modal.classList.remove("activo");
    modal.setAttribute("aria-hidden", "true");
    selectorTipo.value = "";
    tipoSeleccionado = "";
}

selectorTipo.addEventListener("change", () => {
    if (selectorTipo.value) {
        abrirModal(selectorTipo.value);
    }
});

botonCancelar.addEventListener("click", cerrarModal);

botonAceptar.addEventListener("click", async () => {
    const cantidad = Number(campoCantidad.value);

    if (!Number.isInteger(cantidad) || cantidad < 1) {
        alert("Introduce una cantidad entera mayor que cero.");
        campoCantidad.focus();
        return;
    }

    const plantilla = prompts[tipoSeleccionado];

    if (!plantilla) {
        alert("El prompt de este tipo de pregunta todavÃ­a no estÃ¡ incorporado.");
        return;
    }

    const promptFinal = plantilla.replace("__CANTIDAD__", String(cantidad));

    try {
        await navigator.clipboard.writeText(promptFinal);
        cerrarModal();
        alert("Prompt copiado al portapapeles. Ya puedes pegarlo en NotebookLM.");
    } catch (error) {
        alert("No se pudo copiar el prompt. Comprueba los permisos del navegador.");
    }
});

campoCantidad.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") {
        botonAceptar.click();
    }
});

document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && modal.classList.contains("activo")) {
        cerrarModal();
    }
});











// ==========================================
// VISTA PREVIA: COMPLETACIÃ“N MEDIANTE ESCRITURA
// ==========================================

const campoTituloExamen = document.getElementById("titulo-examen");
const botonProcesar = document.getElementById("procesar-preguntas");
const campoPreguntas = document.getElementById("contenido-preguntas");
const botonLimpiarContenido = document.getElementById("limpiar-contenido");
const contadorCaracteres = document.getElementById("contador-caracteres");

const totalPreguntas = document.getElementById("total-preguntas");
const totalTipos = document.getElementById("total-tipos");
const totalErrores = document.getElementById("total-errores");

const estadoVistaPrevia = document.getElementById("estado-vista-previa");
const listaPreguntasPreview = document.getElementById("lista-preguntas-preview");
const botonGuardarExamen = document.getElementById("guardar-examen");
const campoDescripcionExamen = document.getElementById("descripcion-examen");
const selectorCampoEstudio = document.getElementById("campo-estudio");
const botonCrearCampoEstudio = document.getElementById("crear-campo-estudio");
const estadoGuardadoExamen = document.getElementById("estado-guardado-examen");
let examenGuardadoActual = false;
let resultadoConsolidadoActual = null;
const selectorModoConstructor = document.getElementById("modo-constructor-examen");
const contenedorExamenExistente = document.getElementById("contenedor-examen-existente");
const selectorExamenExistente = document.getElementById("examen-existente");
const botonCargarExamenExistente = document.getElementById("cargar-examen-existente");

let modoEdicionExamen = false;
let examenIdEdicionActual = null;

let campoEstudioIdOrigenEdicion = null;
let preguntasOriginalesPorNumero = new Map();

async function cargarExamenesExistentes() {
    selectorExamenExistente.disabled = true;
    botonCargarExamenExistente.disabled = true;
    selectorExamenExistente.replaceChildren(
        new Option("Cargando exámenes...", "")
    );

    const campoEstudioId = selectorCampoEstudio.value;

    if (!campoEstudioId) {
        selectorExamenExistente.replaceChildren(
            new Option("Primero selecciona un campo de estudio", "")
        );
        return;
    }

    try {
        const usuario = auth.currentUser;
        if (!usuario) throw new Error("No hay una sesión docente activa.");

        const token = await usuario.getIdToken();
        const respuesta = await fetch(
            `${URL_API_DOCENTE}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes`,
            {
                method: "GET",
                headers: { "Authorization": `Bearer ${token}` }
            }
        );

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            throw new Error(datos?.error || `Error HTTP ${respuesta.status}`);
        }

        const examenes = Array.isArray(datos) ? datos :
            Array.isArray(datos?.examenes) ? datos.examenes : [];

        selectorExamenExistente.replaceChildren(
            new Option("Selecciona un examen", "")
        );

        examenes.forEach(examen => {
            if (!examen?.id) return;
            const opcion = new Option(
                `${examen.nombre || "Examen sin nombre"} (${examen.estado || "sin estado"})`,
                examen.id
            );
            selectorExamenExistente.appendChild(opcion);
        });

        selectorExamenExistente.disabled = false;
        botonCargarExamenExistente.disabled = examenes.length === 0;

    } catch (error) {
        selectorExamenExistente.replaceChildren(
            new Option("No se pudieron cargar los exámenes", "")
        );
        estadoGuardadoExamen.textContent =
            error.message || "No se pudieron cargar los exámenes.";
    }
}

function mostrarPreguntasRecuperadas(preguntas) {
    listaPreguntasPreview.replaceChildren();

    preguntas.forEach((item, indice) => {
        if (item.tipo === "SELECCION_UNICA") {
            mostrarPreguntasSeleccionUnica([item.pregunta], indice, false);
        } else if (item.tipo === "SELECCION_MULTIPLE") {
            mostrarPreguntasSeleccionMultiple([item.pregunta], indice, false);
        } else if (item.tipo === "VERDADERO_FALSO") {
            mostrarPreguntasVerdaderoFalso([item.pregunta], indice, false);
        } else if (item.tipo === "COMPLETACION_ESCRITURA") {
            mostrarPreguntasCompletacion([item.pregunta], indice, false);
        } else if (item.tipo === "RESPUESTA_CORTA") {
            mostrarPreguntasRespuestaCorta([item.pregunta], indice, false);
        } else if (item.tipo === "SELECCION_SIMPLE_INVERSA") {
            mostrarPreguntasSeleccionSimpleInversa([item.pregunta], indice, false);
        } else if (item.tipo === "DESARROLLO") {
            mostrarPreguntasDesarrollo([item.pregunta], indice, false);
        } else if (item.tipo === "COMPLETACION_OPCIONES") {
            mostrarPreguntasCompletacionOpciones([item.pregunta], indice, false);
        }
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;

    const tipos = new Set(preguntas.map(item => item.tipo));
    totalPreguntas.textContent = preguntas.length;
    totalTipos.textContent = tipos.size;
    totalErrores.textContent = 0;
}

selectorModoConstructor.addEventListener("change", async () => {
    modoEdicionExamen = selectorModoConstructor.value === "editar";
    contenedorExamenExistente.hidden = !modoEdicionExamen;

    examenIdEdicionActual = null;
    campoEstudioIdOrigenEdicion = null;
    preguntasOriginalesPorNumero = new Map();
    examenGuardadoActual = false;
    resultadoConsolidadoActual = null;
    botonGuardarExamen.disabled = true;

    botonGuardarExamen.textContent = modoEdicionExamen
        ? "Actualizar examen"
        : "Guardar examen";

    if (modoEdicionExamen && selectorCampoEstudio.value) {
        await cargarExamenesExistentes();
    }

    estadoGuardadoExamen.textContent = modoEdicionExamen
        ? "Selecciona un examen existente para cargarlo."
        : "Modo de creación de examen nuevo.";
});

selectorCampoEstudio.addEventListener("change", async () => {
    if (modoEdicionExamen) {
        examenIdEdicionActual = null;
    campoEstudioIdOrigenEdicion = null;
        resultadoConsolidadoActual = null;
        examenGuardadoActual = false;

        examenGuardadoActual = false;
        botonGuardarExamen.disabled = true;
        await cargarExamenesExistentes();
    }
});

selectorExamenExistente.addEventListener("change", () => {
    botonCargarExamenExistente.disabled = !selectorExamenExistente.value;
});

botonCargarExamenExistente.addEventListener("click", async () => {
    const campoEstudioId = selectorCampoEstudio.value;
    const examenId = selectorExamenExistente.value;

    if (!campoEstudioId || !examenId) {
        estadoGuardadoExamen.textContent =
            "Selecciona el campo de estudio y el examen que deseas cargar.";
        return;
    }

    botonCargarExamenExistente.disabled = true;
    estadoGuardadoExamen.textContent = "Recuperando el examen y sus preguntas...";

    try {
        const usuario = auth.currentUser;
        if (!usuario) throw new Error("No hay una sesión docente activa.");

        const token = await usuario.getIdToken();
        const respuesta = await fetch(
            `${URL_API_DOCENTE}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/preguntas`,
            {
                method: "GET",
                headers: { "Authorization": `Bearer ${token}` }
            }
        );

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            throw new Error(datos?.error || `Error HTTP ${respuesta.status}`);
        }

        if (!Array.isArray(datos?.preguntas) || datos.preguntas.length === 0) {
            throw new Error("El examen no contiene preguntas recuperables.");
        }

        const contenidoOriginal = typeof datos.contenidoPreguntasOriginal === "string"
            ? datos.contenidoPreguntasOriginal
            : "";

        campoTituloExamen.value = datos.nombre || "";
        campoDescripcionExamen.value = datos.descripcion || "";
        campoPreguntas.value = contenidoOriginal;

        if (contenidoOriginal) {
            localStorage.setItem(CLAVE_CONTENIDO_PREGUNTAS, contenidoOriginal);
        } else {
            localStorage.removeItem(CLAVE_CONTENIDO_PREGUNTAS);
        }
        actualizarContadorCaracteres();

        preguntasOriginalesPorNumero = new Map(
            datos.preguntas.map(p => [Number(p.numeroOriginal), p])
        );

        examenIdEdicionActual = examenId;
        campoEstudioIdOrigenEdicion = campoEstudioId;
        campoEstudioIdOrigenEdicion = campoEstudioId;
        examenGuardadoActual = false;

        const preguntas = datos.preguntas.map(p => ({
            id: p.id,
            numeroOriginal: p.numeroOriginal,
            tipo: p.tipo,
            pregunta: p.pregunta
        }));

        resultadoConsolidadoActual = {
            nombreExamen: campoTituloExamen.value.trim(),
            totalProcesadas: preguntas.length,
            totalAceptadas: preguntas.length,
            totalRechazadas: 0,
            totalTipos: new Set(preguntas.map(p => p.tipo)).size,
            preguntasAceptadas: preguntas,
            preguntasRechazadas: []
        };

        mostrarPreguntasRecuperadas(preguntas);
        botonGuardarExamen.textContent = "Actualizar examen";
        botonGuardarExamen.disabled = false;

        estadoGuardadoExamen.textContent =
            `Examen cargado. ${preguntas.length} preguntas recuperadas. Puedes editar el contenido y procesarlo nuevamente antes de actualizar.`;

    } catch (error) {
        estadoGuardadoExamen.textContent =
            error.message || "No se pudo recuperar el examen.";
    } finally {
        botonCargarExamenExistente.disabled =
            !selectorExamenExistente.value;
    }
});
const botonEditarCampoEstudio = document.getElementById("editar-campo-estudio");

function sincronizarEstadoBotonEditarCampo(forzarBloqueo = false) {
    if (!botonEditarCampoEstudio || !selectorCampoEstudio) {
        return;
    }

    const tieneCampoSeleccionado = Boolean(String(selectorCampoEstudio.value || "").trim());
    botonEditarCampoEstudio.disabled =
        forzarBloqueo || selectorCampoEstudio.disabled || !tieneCampoSeleccionado;
}

function obtenerUsuarioAutenticado() {
    if (auth.currentUser) {
        return Promise.resolve(auth.currentUser);
    }

    return new Promise((resolve) => {
        const cancelar = onAuthStateChanged(auth, (usuario) => {
            cancelar();
            resolve(usuario || null);
        });
    });
}

async function cargarCamposEstudio() {
    selectorCampoEstudio.disabled = true;
    botonCrearCampoEstudio.disabled = true;
    sincronizarEstadoBotonEditarCampo(true);

    try {
        const usuario = await obtenerUsuarioAutenticado();

        if (!usuario) {
            while (selectorCampoEstudio.options.length > 1) {
                selectorCampoEstudio.remove(1);
            }
            estadoGuardadoExamen.textContent = "Inicia sesión como docente para ver los campos de estudio.";
            return;
        }

        const token = await usuario.getIdToken();

        const respuesta = await fetch(
            `${URL_API_DOCENTE}/campos-estudio`,
            {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            throw new Error(
                datos?.error || `Error del servidor: HTTP ${respuesta.status}`
            );
        }

        const campos = Array.isArray(datos?.campos) ? datos.campos : [];

        while (selectorCampoEstudio.options.length > 1) {
            selectorCampoEstudio.remove(1);
        }

        campos.forEach((campo) => {
            if (!campo.id) {
                return;
            }

            const opcion = document.createElement("option");
            opcion.value = campo.id;
            opcion.textContent = campo.nombre;
            selectorCampoEstudio.appendChild(opcion);
        });

        estadoGuardadoExamen.textContent = "";
    } catch (error) {
        console.error("Error al cargar los campos de estudio:", error);

        estadoGuardadoExamen.textContent =
            error.message || "No se pudieron cargar los campos de estudio.";
    } finally {
        selectorCampoEstudio.disabled = false;
        botonCrearCampoEstudio.disabled = false;
        sincronizarEstadoBotonEditarCampo();
    }
}

async function crearCampoEstudio() {
    const nombre = window.prompt("Escribe el nombre del nuevo campo de estudio:");

    if (nombre === null) {
        return;
    }

    const nombreLimpio = nombre.trim();

    if (!nombreLimpio) {
        estadoGuardadoExamen.textContent =
            "Debes escribir un nombre para el campo de estudio.";
        return;
    }

    const usuario = await obtenerUsuarioAutenticado();

    if (!usuario) {
        estadoGuardadoExamen.textContent =
            "Debes iniciar sesión como docente para crear el campo.";
        return;
    }

    const textoOriginalBoton = botonCrearCampoEstudio.textContent;

    botonCrearCampoEstudio.disabled = true;
    botonEditarCampoEstudio.disabled = true;
    botonCrearCampoEstudio.textContent = "Creando campo...";

    try {
        const token = await usuario.getIdToken();

        const respuesta = await fetch(
            `${URL_API_DOCENTE}/campos-estudio`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    nombre: nombreLimpio
                })
            }
        );

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            throw new Error(
                datos?.error || `Error del servidor: HTTP ${respuesta.status}`
            );
        }

        if (!datos?.campoEstudioId) {
            throw new Error("El servidor no devolvió el identificador del campo.");
        }

        let opcion = Array.from(selectorCampoEstudio.options).find(
            (elemento) => elemento.value === datos.campoEstudioId
        );

        if (!opcion) {
            opcion = document.createElement("option");
            opcion.value = datos.campoEstudioId;
            opcion.textContent = datos.nombre || nombreLimpio;
            selectorCampoEstudio.appendChild(opcion);
        }

        selectorCampoEstudio.value = datos.campoEstudioId;

        estadoGuardadoExamen.textContent =
            `Campo de estudio "${datos.nombre || nombreLimpio}" creado y seleccionado correctamente.`;

    } catch (error) {
        console.error("Error al crear el campo de estudio:", error);

        estadoGuardadoExamen.textContent =
            error.message || "No se pudo crear el campo de estudio.";

    } finally {
        botonCrearCampoEstudio.textContent = textoOriginalBoton;
        botonCrearCampoEstudio.disabled = false;
        sincronizarEstadoBotonEditarCampo();
    }
}

async function renombrarCampoEstudio() {
    if (!selectorCampoEstudio || !botonEditarCampoEstudio) {
        return;
    }

    const campoEstudioId = String(selectorCampoEstudio.value || "").trim();
    if (!campoEstudioId) {
        estadoGuardadoExamen.textContent = "Selecciona un campo de estudio antes de editarlo.";
        sincronizarEstadoBotonEditarCampo();
        return;
    }

    const opcionActual = selectorCampoEstudio.options[selectorCampoEstudio.selectedIndex];
    const nombreActual = (opcionActual?.textContent || "").trim();

    const nuevoNombre = window.prompt("Escribe el nuevo nombre del campo de estudio:", nombreActual);
    if (nuevoNombre === null) {
        return;
    }

    const nombreLimpio = nuevoNombre.trim();
    if (!nombreLimpio) {
        estadoGuardadoExamen.textContent = "El nombre del campo de estudio no puede estar vacío.";
        return;
    }

    if (nombreLimpio === nombreActual) {
        estadoGuardadoExamen.textContent = "El nombre no cambió.";
        return;
    }

    const usuario = await obtenerUsuarioAutenticado();
    if (!usuario) {
        estadoGuardadoExamen.textContent = "Debes iniciar sesión como docente para renombrar el campo.";
        return;
    }

    const textoOriginalBoton = botonEditarCampoEstudio.textContent;
    botonEditarCampoEstudio.disabled = true;
    selectorCampoEstudio.disabled = true;
    botonEditarCampoEstudio.textContent = "Guardando...";

    try {
        const token = await usuario.getIdToken();

        const respuesta = await fetch(
            `${URL_API_DOCENTE}/campos-estudio/${encodeURIComponent(campoEstudioId)}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ nombre: nombreLimpio })
            }
        );

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            throw new Error(datos?.error || `Error del servidor: HTTP ${respuesta.status}`);
        }

        const nombreFinal = (datos?.nombre || nombreLimpio).trim();
        const idFinal = datos?.campoEstudioId || campoEstudioId;

        const opcion = Array.from(selectorCampoEstudio.options).find(
            (el) => el.value === idFinal
        );
        if (opcion) {
            opcion.textContent = nombreFinal;
        }

        selectorCampoEstudio.value = idFinal;
        estadoGuardadoExamen.textContent =
            datos?.mensaje || `Campo de estudio renombrado a "${nombreFinal}".`;
    } catch (error) {
        console.error("Error al renombrar el campo de estudio:", error);
        estadoGuardadoExamen.textContent =
            error.message || "No se pudo renombrar el campo de estudio.";
    } finally {
        botonEditarCampoEstudio.textContent = textoOriginalBoton;
        selectorCampoEstudio.disabled = false;
        sincronizarEstadoBotonEditarCampo();
    }
}

selectorCampoEstudio.addEventListener("change", () => {
    sincronizarEstadoBotonEditarCampo();
});

botonCrearCampoEstudio.addEventListener("click", crearCampoEstudio);

if (botonEditarCampoEstudio) {
    botonEditarCampoEstudio.addEventListener("click", renombrarCampoEstudio);
}

onAuthStateChanged(auth, (usuario) => {
    if (usuario) {
        cargarCamposEstudio();
    } else {
        while (selectorCampoEstudio.options.length > 1) {
            selectorCampoEstudio.remove(1);
        }
        sincronizarEstadoBotonEditarCampo(true);
    }
});

const {
    mostrarPreguntasCompletacion,
    mostrarPreguntasSeleccionUnica,
    mostrarPreguntasSeleccionMultiple,
    mostrarPreguntasVerdaderoFalso,
    mostrarPreguntasRespuestaCorta,
    mostrarPreguntasDesarrollo,
    mostrarPreguntasCompletacionOpciones,
    mostrarPreguntasSeleccionSimpleInversa
} = crearRenderizadoresVistaPrevia(listaPreguntasPreview, estadoVistaPrevia);
const CLAVE_CONTENIDO_PREGUNTAS = "constructor_examenes_contenido_preguntas_v1";

const actualizarContadorCaracteres = () => {
    const cantidad = campoPreguntas.value.length;
    contadorCaracteres.textContent = `${cantidad} ${cantidad === 1 ? "carÃ¡cter" : "caracteres"}`;
};

campoPreguntas.value = localStorage.getItem(CLAVE_CONTENIDO_PREGUNTAS) || "";
actualizarContadorCaracteres();

campoPreguntas.addEventListener("input", () => {
    localStorage.setItem(CLAVE_CONTENIDO_PREGUNTAS, campoPreguntas.value);
    actualizarContadorCaracteres();
});

botonLimpiarContenido.addEventListener("click", () => {
    campoPreguntas.value = "";
    localStorage.removeItem(CLAVE_CONTENIDO_PREGUNTAS);
    actualizarContadorCaracteres();
    campoPreguntas.focus();
});

botonProcesar.addEventListener("click", () => {
    resultadoConsolidadoActual = null;
    botonGuardarExamen.disabled = true;
    const nombreExamen = campoTituloExamen.value.trim();

    if (!nombreExamen) {
        alert("Escribe el nombre del examen antes de procesar las preguntas.");
        campoTituloExamen.focus();
        return;
    }
    const contenido = campoPreguntas.value.trim().replace(/\\_/g, "_");

    if (!contenido) {
        alert("Pega primero las preguntas generadas por NotebookLM.");
        campoPreguntas.focus();
        return;
    }

    const separacion = separarPreguntas(contenido);

    if (separacion.preguntas.length === 0 && separacion.errores.length === 0) {
        alert("No se encontraron preguntas para procesar.");
        return;
    }

    const preguntasAceptadas = [];
    const preguntasRechazadas = [];

    separacion.errores.forEach(error => {
        preguntasRechazadas.push({
            numero: error.numero,
            tipo: error.tipo || "NO_IDENTIFICADO",
            errores: [{
                campo: "ESTRUCTURA",
                motivo: error.motivo
            }]
        });
    });

    separacion.preguntas.forEach(pregunta => {
        const bloqueIndividual =
            `[TIPO: ${pregunta.tipo}]\n${pregunta.contenido}\n[FIN_PREGUNTA]`;

        let resultadoMotor;

        if (pregunta.tipo === "SELECCION_UNICA") {
            resultadoMotor = procesarSeleccionUnica(bloqueIndividual);

        } else if (pregunta.tipo === "SELECCION_SIMPLE_INVERSA") {
            resultadoMotor = procesarSeleccionSimpleInversa(bloqueIndividual);

        } else if (pregunta.tipo === "SELECCION_MULTIPLE") {
            resultadoMotor = procesarSeleccionMultiple(bloqueIndividual);

        } else if (pregunta.tipo === "VERDADERO_FALSO") {
            resultadoMotor = procesarVerdaderoFalso(bloqueIndividual);

        } else if (pregunta.tipo === "RESPUESTA_CORTA") {
            resultadoMotor = procesarRespuestaCorta(bloqueIndividual);

        } else if (pregunta.tipo === "DESARROLLO") {
            resultadoMotor = procesarDesarrollo(bloqueIndividual);

        } else if (pregunta.tipo === "COMPLETACION_OPCIONES") {
            resultadoMotor = procesarCompletacionOpciones(bloqueIndividual);

        } else if (pregunta.tipo === "COMPLETACION_ESCRITURA") {
            resultadoMotor = procesarCompletacionEscritura(bloqueIndividual);

        } else {
            preguntasRechazadas.push({
                numero: pregunta.numero,
                tipo: pregunta.tipo,
                errores: [{
                    campo: "TIPO",
                    motivo: `El tipo "${pregunta.tipo}" todavÃ­a no tiene un motor implementado.`
                }]
            });

            return;
        }

        resultadoMotor.preguntasAceptadas.forEach(preguntaAceptada => {
            const preguntaAnterior = preguntasOriginalesPorNumero.get(
                Number(pregunta.numero)
            );

            let preguntaConIdentificadoresPrevios = preguntaAceptada;

            if (
                preguntaAnterior &&
                Array.isArray(preguntaAnterior.pregunta?.opciones) &&
                Array.isArray(preguntaAceptada.opciones)
            ) {
                const idsPorLetra = new Map(
                    preguntaAnterior.pregunta.opciones
                        .filter(opcion => opcion && opcion.id && opcion.letra)
                        .map(opcion => [opcion.letra.toUpperCase(), opcion.id])
                );

                preguntaConIdentificadoresPrevios = {
                    ...preguntaAceptada,
                    opciones: preguntaAceptada.opciones.map(opcion => ({
                        ...opcion,
                        ...(idsPorLetra.has(String(opcion.letra).toUpperCase())
                            ? { id: idsPorLetra.get(String(opcion.letra).toUpperCase()) }
                            : {})
                    }))
                };
            }

            const preguntaConIdentificadores =
                asignarIdentificadoresOpciones(preguntaConIdentificadoresPrevios);

            preguntasAceptadas.push({
                id: preguntaAnterior?.id,
                numeroOriginal: pregunta.numero,
                tipo: pregunta.tipo,
                pregunta: preguntaConIdentificadores
            });
        });

        resultadoMotor.preguntasRechazadas.forEach(rechazo => {
            preguntasRechazadas.push({
                ...rechazo,
                numero: pregunta.numero,
                tipo: pregunta.tipo
            });
        });
    });

    preguntasAceptadas.sort(
        (a, b) => a.numeroOriginal - b.numeroOriginal
    );

    listaPreguntasPreview.replaceChildren();

    preguntasAceptadas.forEach((item, indice) => {
        if (item.tipo === "SELECCION_UNICA") {
            mostrarPreguntasSeleccionUnica(
                [item.pregunta],
                indice,
                false
            );

        } else if (item.tipo === "SELECCION_MULTIPLE") {
            mostrarPreguntasSeleccionMultiple(
                [item.pregunta],
                indice,
                false
            );

        } else if (item.tipo === "VERDADERO_FALSO") {
            mostrarPreguntasVerdaderoFalso(
                [item.pregunta],
                indice,
                false
            );

        } else if (item.tipo === "COMPLETACION_ESCRITURA") {
            mostrarPreguntasCompletacion(
                [item.pregunta],
                indice,
                false
            );

        } else if (item.tipo === "RESPUESTA_CORTA") {
            mostrarPreguntasRespuestaCorta(
                [item.pregunta],
                indice,
                false
            );

        } else if (item.tipo === "SELECCION_SIMPLE_INVERSA") {
            mostrarPreguntasSeleccionSimpleInversa(
                [item.pregunta],
                indice,
                false
            );
        } else if (item.tipo === "DESARROLLO") {
            mostrarPreguntasDesarrollo(
                [item.pregunta],
                indice,
                false
            );

        } else if (item.tipo === "COMPLETACION_OPCIONES") {
            mostrarPreguntasCompletacionOpciones(
                [item.pregunta],
                indice,
                false
            );
        }
    });

    estadoVistaPrevia.hidden = preguntasAceptadas.length > 0;

    const tiposAceptados = new Set(
        preguntasAceptadas.map(item => item.tipo)
    );

    const resultadoConsolidado = resultadoConsolidadoActual = {
        nombreExamen,
        totalProcesadas: separacion.preguntas.length + separacion.errores.length,
        totalAceptadas: preguntasAceptadas.length,
        totalRechazadas: preguntasRechazadas.length,
        totalTipos: tiposAceptados.size,
        preguntasAceptadas,
        preguntasRechazadas
    };

    preguntasOriginalesPorNumero = new Map(
        preguntasAceptadas.map(item => [
            Number(item.numeroOriginal),
            item
        ])
    );
    botonGuardarExamen.disabled = resultadoConsolidado.totalAceptadas === 0;
    console.log("RESULTADO CONSOLIDADO:", resultadoConsolidado);
    console.table(preguntasRechazadas);
    console.log(
        "ERRORES DETALLADOS:",
        JSON.stringify(preguntasRechazadas, null, 2)
    );

    totalPreguntas.textContent = resultadoConsolidado.totalAceptadas;
    totalTipos.textContent = resultadoConsolidado.totalTipos;
    totalErrores.textContent = resultadoConsolidado.totalRechazadas;
});


// GUARDADO DE EXAMEN EN FIRESTORE

botonGuardarExamen.addEventListener("click", async () => {
    if (examenGuardadoActual) return;

    if (
        !resultadoConsolidadoActual ||
        !Array.isArray(resultadoConsolidadoActual.preguntasAceptadas) ||
        resultadoConsolidadoActual.preguntasAceptadas.length === 0
    ) {
        estadoGuardadoExamen.textContent =
            "Primero debes procesar y aceptar al menos una pregunta.";
        return;
    }

    const nombreActual = campoTituloExamen.value.trim();

    if (!modoEdicionExamen &&
        nombreActual !== resultadoConsolidadoActual.nombreExamen) {
        estadoGuardadoExamen.textContent =
            "El nombre del examen cambió. Vuelve a procesar las preguntas antes de guardar.";
        return;
    }

    const campoEstudioId = selectorCampoEstudio.value;

    if (!campoEstudioId) {
        estadoGuardadoExamen.textContent =
            "Selecciona un campo de estudio antes de guardar el examen.";
        return;
    }

    if (modoEdicionExamen && !examenIdEdicionActual) {
        estadoGuardadoExamen.textContent =
            "Primero debes cargar el examen que deseas actualizar.";
        return;
    }

    const usuario = auth.currentUser;

    if (!usuario) {
        estadoGuardadoExamen.textContent =
            "No hay una sesión docente activa.";
        return;
    }

    const textoOriginalBoton = botonGuardarExamen.textContent;
    botonGuardarExamen.disabled = true;
    botonGuardarExamen.textContent = modoEdicionExamen
        ? "Actualizando..."
        : "Guardando...";
    estadoGuardadoExamen.textContent = modoEdicionExamen
        ? "Actualizando el examen y sus preguntas..."
        : "Guardando el examen y sus preguntas...";

    try {
        const token = await usuario.getIdToken();

        const url = modoEdicionExamen
            ? `${URL_API_DOCENTE}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenIdEdicionActual)}`
            : `${URL_API_DOCENTE}`;

        const respuesta = await fetch(url, {
            method: modoEdicionExamen ? "PATCH" : "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                nombre: nombreActual,
                descripcion: campoDescripcionExamen.value.trim(),
                campoEstudioId,
                campoEstudioOrigenId: campoEstudioIdOrigenEdicion || campoEstudioId,
                campoEstudioOrigenId: campoEstudioIdOrigenEdicion || campoEstudioId,
                preguntas: resultadoConsolidadoActual.preguntasAceptadas,
                contenidoPreguntasOriginal: campoPreguntas.value
            })
        });

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            throw new Error(
                datos?.error || `Error del servidor: HTTP ${respuesta.status}`
            );
        }

        examenGuardadoActual = true;
        if (modoEdicionExamen) {
            campoEstudioIdOrigenEdicion = campoEstudioId;

            if (Array.isArray(datos?.preguntas)) {
                resultadoConsolidadoActual.preguntasAceptadas = datos.preguntas;
                preguntasOriginalesPorNumero = new Map(
                    datos.preguntas.map(pregunta => [
                        Number(pregunta.numeroOriginal),
                        pregunta
                    ])
                );
            }

            estadoGuardadoExamen.textContent =
                `Examen actualizado correctamente. Preguntas: ${datos?.totalPreguntas ?? resultadoConsolidadoActual.totalAceptadas}. Identificador: ${examenIdEdicionActual}`;
        } else {
            examenIdEdicionActual = datos?.examenId || null;
            estadoGuardadoExamen.textContent =
                `Examen guardado correctamente. Preguntas: ${datos?.totalPreguntas ?? resultadoConsolidadoActual.totalAceptadas}. Identificador: ${datos?.examenId || "no informado"}`;
        }

    } catch (error) {
        console.error("Error al guardar o actualizar el examen:", error);
        estadoGuardadoExamen.textContent =
            error.message || "No se pudo guardar el examen.";
    } finally {
        botonGuardarExamen.textContent = textoOriginalBoton;
        botonGuardarExamen.disabled =
            examenGuardadoActual ||
            !resultadoConsolidadoActual ||
            resultadoConsolidadoActual.totalAceptadas === 0;
    }
});



