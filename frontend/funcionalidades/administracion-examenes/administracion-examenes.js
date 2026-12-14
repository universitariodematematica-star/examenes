import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE } from "../../configuracion/api.js";
import {
    formatearEstado,
    formatearModalidadSeleccion,
    formatearModalidadPuntuacion,
    mostrarTodasLasPropiedades
} from "./motor-propiedades-examen.js";
import { mostrarPreguntas } from "./motor-banco-preguntas.js";
import { crearMotorResumenBateria } from "./motor-resumen-bateria.js";
import { crearMotorCargaExamenes } from "./motor-carga-examenes.js";

const API = API_BASE + "/api/docente/examenes";

const selectorCampo = document.getElementById("campo-estudio-administracion");
const selectorExamen = document.getElementById("examen-administracion");
const estadoCatalogo = document.getElementById("estado-catalogo");
const estadoDetalle = document.getElementById("estado-detalle");
const detalleExamen = document.getElementById("detalle-examen");
const enlaceEditar = document.getElementById("enlace-editar-configuracion");
const contenedorPropiedades = document.getElementById("todas-propiedades-examen");
const botonAlternarBanco = document.getElementById("boton-alternar-banco-preguntas");
const cuerpoBancoPreguntas = document.getElementById("cuerpo-banco-preguntas");
const estadoPreguntas = document.getElementById("estado-preguntas-detalle");
const listaPreguntas = document.getElementById("lista-preguntas-examen");

let bancoExpandido = true;

function establecerOpcion(selector, valor, texto) {
    selector.replaceChildren();
    const opcion = document.createElement("option");
    opcion.value = valor;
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

async function consultarAPI(ruta) {
    const token = await obtenerToken();
    const respuesta = await fetch(`${API}${ruta}`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    const datos = await respuesta.json();
    if (!respuesta.ok) {
        throw new Error(datos.error || "No se pudo consultar la información.");
    }
    return datos;
}

function establecerTexto(id, valor) {
    const el = document.getElementById(id);
    if (el) el.textContent = valor;
}

const { limpiarBateria, cargarResumenBateria } = crearMotorResumenBateria({
    consultarAPI,
    establecerTexto
});
function establecerEstadoBancoColapsable(expandido) {
    bancoExpandido = Boolean(expandido);
    if (cuerpoBancoPreguntas) {
        cuerpoBancoPreguntas.hidden = !bancoExpandido;
    }
    if (botonAlternarBanco) {
        botonAlternarBanco.setAttribute("aria-expanded", String(bancoExpandido));
        botonAlternarBanco.textContent = bancoExpandido
            ? "Contraer preguntas"
            : "Expandir preguntas";
    }
}

function limpiarDetalle() {
    detalleExamen.hidden = true;
    estadoDetalle.textContent = "";
    limpiarBateria();
    if (contenedorPropiedades) contenedorPropiedades.replaceChildren();
    if (listaPreguntas) listaPreguntas.replaceChildren();
    if (estadoPreguntas) estadoPreguntas.textContent = "";
    establecerEstadoBancoColapsable(true);
}

function mostrarDetalle(metaExamen, configData, preguntasData) {
    const configuracion = configData?.configuracion;
    const puntuacion = configuracion?.puntuacion;
    const seleccion = configuracion?.seleccionPreguntas;
    const estadoValor = configData?.estado ?? metaExamen?.estado ?? "";
    const nombreExamenMostrar = metaExamen?.nombre || preguntasData?.nombre || "Examen";
    const nombreCampoMostrar = metaExamen?.campoEstudioNombre || "";

    establecerTexto("nombre-examen-detalle", nombreExamenMostrar);
    establecerTexto("nombre-campo-detalle", nombreCampoMostrar);

    const estado = document.getElementById("estado-examen-detalle");
    estado.textContent = formatearEstado(estadoValor);
    estado.className = "estado-examen";
    if (estadoValor === "publicado" || estadoValor === "borrador") {
        estado.classList.add(estadoValor);
    }

    

    establecerTexto(
        "duracion-detalle",
        configuracion?.duracionMinutos != null
            ? `${configuracion.duracionMinutos} minutos`
            : "No configurada"
    );

    establecerTexto(
        "aleatorizar-preguntas-detalle",
        configuracion
            ? (configuracion.aleatorizarPreguntas ? "Sí" : "No")
            : "No configurada"
    );

    establecerTexto(
        "aleatorizar-respuestas-detalle",
        configuracion
            ? (configuracion.aleatorizarRespuestas ? "Sí" : "No")
            : "No configurada"
    );

    establecerTexto(
        "cantidad-preguntas-detalle",
        seleccion?.cantidadTotal ?? "No configurada"
    );

    establecerTexto(
        "modalidad-seleccion-detalle",
        formatearModalidadSeleccion(seleccion)
    );

    establecerTexto(
        "puntuacion-maxima-detalle",
        puntuacion?.puntuacionMaxima != null
            ? `${puntuacion.puntuacionMaxima} puntos`
            : "No configurada"
    );

    establecerTexto(
        "modalidad-puntuacion-detalle",
        formatearModalidadPuntuacion(puntuacion)
    );

    const parametros = new URLSearchParams({
        campoEstudioId: metaExamen.campoEstudioId,
        examenId: metaExamen.id
    });

    enlaceEditar.href =
        `../../funcionalidades/configuracion-examenes/configuracion-examenes.html?${parametros.toString()}`;

    mostrarTodasLasPropiedades(metaExamen, configData, preguntasData, contenedorPropiedades);
    mostrarPreguntas(preguntasData, listaPreguntas, estadoPreguntas);
    establecerEstadoBancoColapsable(true);

    detalleExamen.hidden = false;

    estadoDetalle.textContent = configuracion
        ? ""
        : "Este examen todavía no tiene una configuración registrada.";
}

const motorCargaExamenes = crearMotorCargaExamenes({
    selectorCampo,
    selectorExamen,
    estadoCatalogo,
    estadoDetalle,
    establecerOpcion,
    consultarAPI,
    limpiarDetalle,
    mostrarDetalle,
    cargarResumenBateria
});
if (botonAlternarBanco) {
    botonAlternarBanco.addEventListener("click", () => {
        establecerEstadoBancoColapsable(!bancoExpandido);
    });
}

selectorCampo.addEventListener("change", () => {
    limpiarDetalle();
    motorCargaExamenes.actualizarSelectorExamenes();
    const campoNombre = selectorCampo.value
        ? selectorCampo.options[selectorCampo.selectedIndex].textContent
        : "Todos los campos";
    const cantidad = selectorExamen.disabled
        ? 0
        : Math.max(0, selectorExamen.options.length - 1);
    estadoCatalogo.textContent = `Filtro "${campoNombre}": ${cantidad} examen(es) disponible(s).`;
});

selectorExamen.addEventListener("change", motorCargaExamenes.cargarExamenSeleccionado);

motorCargaExamenes.cargarCatalogoInicial();

