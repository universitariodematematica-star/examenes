import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { authEstudiante } from "../../configuracion/firebase/firebase-auth-estudiante.js";
import { API_BASE } from "../../configuracion/api.js";

const API_EXAMENES =
    API_BASE + "/api/estudiante/examenes";
const API_VERIFICACION =
    API_BASE + "/api/estudiante/verificacion";
const API_CALIFICACIONES =
    API_BASE + "/api/estudiante/calificaciones";

const RUTA_ACCESO = "./acceso-estudiante.html";

const nombreEstudiante = document.getElementById("nombre-estudiante");
const nombreBienvenida = document.getElementById("nombre-bienvenida");
const nombrePerfil = document.getElementById("nombre-perfil");

const avatarEstudiante = document.getElementById("avatar-estudiante");
const avatarEncabezado = document.getElementById("avatar-encabezado");

const botonCerrarSesion = document.getElementById("boton-cerrar-sesion");

const botonesSeccion = document.querySelectorAll("[data-seccion]");
const panelesSeccion = document.querySelectorAll("[data-contenido]");
const listaExamenes = document.getElementById("lista-examenes");

function formatearFecha(fecha) {
    if (!fecha) return "No disponible";

    const valor = new Date(fecha);

    if (Number.isNaN(valor.getTime())) {
        return "No disponible";
    }

    return new Intl.DateTimeFormat("es-EC", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Guayaquil"
    }).format(valor);
}

function mostrarMensajeExamenes(mensaje) {
    listaExamenes.replaceChildren();

    const parrafo = document.createElement("p");
    parrafo.textContent = mensaje;

    listaExamenes.appendChild(parrafo);
}

function mostrarExamenes(examenes) {
    listaExamenes.replaceChildren();

    if (!examenes.length) {
        mostrarMensajeExamenes(
            "Actualmente no tienes exámenes asignados."
        );
        return;
    }

    const etiquetasEstado = {
        pendiente: "Pendiente de apertura",
        activo: "Disponible",
        sin_intentos: "Sin intentos disponibles",
        vencido: "Plazo finalizado",
        configuracion_incompleta: "Disponibilidad no configurada"
    };

    const contenedorTabla = document.createElement("div");
    contenedorTabla.className = "tabla-examenes-contenedor";

    const tabla = document.createElement("table");
    tabla.className = "tabla-examenes";

    const thead = document.createElement("thead");
    const filaCabecera = document.createElement("tr");
    ["Examen", "Campo de estudio", "Vigencia", "Intentos", "Estado", "Acción"].forEach((textoCol) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = textoCol;
        filaCabecera.appendChild(th);
    });
    thead.appendChild(filaCabecera);

    const tbody = document.createElement("tbody");

    examenes.forEach((examen) => {
        const fila = document.createElement("tr");
        fila.className = "fila-examen";

        const celdaExamen = document.createElement("td");
        celdaExamen.className = "celda-titulo-examen";
        celdaExamen.dataset.label = "Examen";
        const titulo = document.createElement("span");
        titulo.className = "titulo-examen-tabla";
        titulo.textContent = examen.nombreExamen || "Examen";
        celdaExamen.appendChild(titulo);

        const celdaCampo = document.createElement("td");
        celdaCampo.className = "celda-campo-examen";
        celdaCampo.dataset.label = "Campo de estudio";
        celdaCampo.textContent = examen.nombreCampoEstudio || "Campo no disponible";

        const celdaVigencia = document.createElement("td");
        celdaVigencia.className = "celda-vigencia-examen";
        celdaVigencia.dataset.label = "Vigencia";

        const lineaInicio = document.createElement("div");
        lineaInicio.className = "fecha-inicio-tabla";
        lineaInicio.textContent = `Apertura: ${formatearFecha(examen.fechaHoraInicio)}`;

        const lineaFin = document.createElement("div");
        lineaFin.className = "fecha-fin-tabla";
        lineaFin.textContent = `Cierre: ${formatearFecha(examen.fechaHoraFin)}`;

        celdaVigencia.append(lineaInicio, lineaFin);

        const celdaIntentos = document.createElement("td");
        celdaIntentos.className = "celda-intentos-examen";
        celdaIntentos.dataset.label = "Intentos";

        const rawPermitidos = examen.intentosPermitidos ?? examen.maxIntentos ?? examen.intentosMaximos ?? examen.maximoIntentos; const numPermitidos = (typeof rawPermitidos === "number" && Number.isFinite(rawPermitidos)) ? rawPermitidos : (typeof rawPermitidos === "string" && rawPermitidos.trim() !== "" && Number.isFinite(Number(rawPermitidos)) ? Number(rawPermitidos) : null); const totalPermitidos = numPermitidos !== null ? numPermitidos : "No definido";
        const consumidos =
            typeof examen.intentosConsumidos === "number"
                ? examen.intentosConsumidos
                : 0;

        celdaIntentos.textContent = `${consumidos} / ${totalPermitidos}`;
        celdaIntentos.title = `Intentos consumidos: ${consumidos} · Intentos totales: ${totalPermitidos}`;

        const celdaEstado = document.createElement("td");
        celdaEstado.className = "celda-estado-examen";
        celdaEstado.dataset.label = "Estado";

        const estado = document.createElement("span");
        estado.className = `estado-examen estado-${examen.estadoDisponibilidad}`;
        estado.textContent =
            etiquetasEstado[examen.estadoDisponibilidad] ||
            "Estado no disponible";
        celdaEstado.appendChild(estado);

        const celdaAccion = document.createElement("td");
        celdaAccion.className = "celda-accion-examen";
        celdaAccion.dataset.label = "Acción";

        const tieneIntentosRestantes =
            typeof totalPermitidos !== "number" || consumidos < totalPermitidos;

        if (
            examen.estadoDisponibilidad === "activo" &&
            tieneIntentosRestantes &&
            examen.campoEstudioId &&
            examen.examenId
        ) {
            const botonAbrir = document.createElement("button");
            botonAbrir.type = "button";
            botonAbrir.className = "boton-abrir-examen boton-abrir-examen--compacto";
            botonAbrir.textContent = "Abrir examen";

            botonAbrir.addEventListener("click", () => {
                const url = new URL(
                    "../../funcionalidades/presentacion-examen/presentacion-examen.html",
                    window.location.href
                );

                url.searchParams.set(
                    "campoEstudioId",
                    examen.campoEstudioId
                );

                url.searchParams.set(
                    "examenId",
                    examen.examenId
                );

                window.location.href = url.toString();
            });

            celdaAccion.appendChild(botonAbrir);
        } else {
            const sinAccion = document.createElement("span");
            sinAccion.className = "sin-accion-examen";
            sinAccion.textContent = "—";
            celdaAccion.appendChild(sinAccion);
        }

        fila.append(
            celdaExamen,
            celdaCampo,
            celdaVigencia,
            celdaIntentos,
            celdaEstado,
            celdaAccion
        );
        tbody.appendChild(fila);
    });

    tabla.append(thead, tbody);
    contenedorTabla.appendChild(tabla);
    listaExamenes.appendChild(contenedorTabla);
}

async function cargarExamenes(token) {
    try {
        const respuesta = await fetch(API_EXAMENES, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(
                resultado.error || "No se pudieron consultar los exámenes."
            );
        }

        mostrarExamenes(resultado.examenes || []);

    } catch (error) {
        console.error("Error al cargar los exámenes:", error);

        mostrarMensajeExamenes(
            "No fue posible cargar tus exámenes. Intenta actualizar la página."
        );
    }
}

function mostrarSeccion(nombre) {
    botonesSeccion.forEach((boton) => {
        const seleccionada = boton.dataset.seccion === nombre;

        boton.classList.toggle("activa", seleccionada);

        if (seleccionada) {
            boton.setAttribute("aria-current", "page");
        } else {
            boton.removeAttribute("aria-current");
        }
    });

    panelesSeccion.forEach((panel) => {
        panel.hidden = panel.dataset.contenido !== nombre;
    });

    if (nombre === "calificaciones" && typeof cargarCalificacionesEstudiante === "function") {
        cargarCalificacionesEstudiante();
    }
}

botonesSeccion.forEach((boton) => {
    boton.addEventListener("click", () => {
        mostrarSeccion(boton.dataset.seccion);
    });
});

botonCerrarSesion.addEventListener("click", async () => {
    botonCerrarSesion.disabled = true;

    try {
        await signOut(authEstudiante);
        window.location.replace(RUTA_ACCESO);
    } catch (error) {
        console.error("Error al cerrar la sesión:", error);
        botonCerrarSesion.disabled = false;
        alert("No se pudo cerrar la sesión. Inténtalo nuevamente.");
    }
});

onAuthStateChanged(authEstudiante, async (usuario) => {
    if (!usuario) {
        window.location.replace(RUTA_ACCESO);
        return;
    }

    try {
        const token = await usuario.getIdToken();

        const respuesta = await fetch(API_VERIFICACION, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok || resultado.estado !== "autorizado") {
            await signOut(authEstudiante);
            window.location.replace(RUTA_ACCESO);
            return;
        }

        await cargarExamenes(token);
        const nombre = resultado.nombre || "Estudiante";
        const inicial = nombre.trim().charAt(0).toUpperCase() || "E";

        nombreEstudiante.textContent = nombre;
        nombreBienvenida.textContent = nombre;
        if (nombrePerfil) { nombrePerfil.textContent = nombre; }

        avatarEstudiante.textContent = inicial;
        avatarEncabezado.textContent = inicial;

    } catch (error) {
        console.error("Error al verificar la sesión del estudiante:", error);

        try {
            await signOut(authEstudiante);
        } finally {
            window.location.replace(RUTA_ACCESO);
        }
    }
});




const seccionCalificacionesFiltros = document.getElementById("filtros-calificaciones");
const filtroCampoEstudio = document.getElementById("filtro-campo-estudio");
const filtroNombreExamen = document.getElementById("filtro-nombre-examen");
const botonLimpiarFiltrosCalif = document.getElementById("boton-limpiar-filtros-calif");
const contenedorCalificaciones = document.getElementById("contenedor-calificaciones");

let datosCalificacionesCache = {
    examenes: [],
    maxIntentosColumnas: 0
};
let calificacionesCargadas = false;

function formatearNumeroFraccion(valor) {
    if (typeof valor !== "number" || !Number.isFinite(valor)) return null;
    const redondeado = Math.round(valor * 100) / 100;
    return Number.isInteger(redondeado) ? String(redondeado) : String(redondeado);
}

function formatearFraccionCalificacion(intento) {
    if (!intento) return "—";
    if (intento.publicada === false || intento.estadoPublicacion === "pendiente_publicacion") {
        return "Pendiente de publicación";
    }
    const num = formatearNumeroFraccion(intento.puntaje);
    const den = formatearNumeroFraccion(intento.puntuacionMaxima);
    if (num !== null && den !== null) {
        return `${num} / ${den}`;
    }
    if (num !== null) {
        return `${num} / —`;
    }
    return "—";
}

function mostrarEstadoCalificaciones(mensaje) {
    if (!contenedorCalificaciones) return;
    contenedorCalificaciones.replaceChildren();
    const p = document.createElement("p");
    p.id = "estado-calificaciones";
    p.className = "texto-provisional";
    p.textContent = mensaje;
    contenedorCalificaciones.appendChild(p);
}

function poblarOpcionesExamenes(campoSeleccionado) {
    if (!filtroNombreExamen) return;
    const valorActual = filtroNombreExamen.value;
    const examenesDisponibles = (datosCalificacionesCache.examenes || []).filter((ex) => {
        if (!campoSeleccionado) return true;
        return ex.nombreCampoEstudio === campoSeleccionado;
    });

    const nombresUnicos = Array.from(
        new Set(examenesDisponibles.map((ex) => ex.nombreExamen).filter(Boolean))
    );

    filtroNombreExamen.replaceChildren();
    const optTodos = document.createElement("option");
    optTodos.value = "";
    optTodos.textContent = "Todos los exámenes";
    filtroNombreExamen.appendChild(optTodos);

    nombresUnicos.forEach((nombreEx) => {
        const opt = document.createElement("option");
        opt.value = nombreEx;
        opt.textContent = nombreEx;
        filtroNombreExamen.appendChild(opt);
    });

    if (valorActual && nombresUnicos.includes(valorActual)) {
        filtroNombreExamen.value = valorActual;
    } else {
        filtroNombreExamen.value = "";
    }
}

function inicializarFiltrosCalificaciones(examenes) {
    if (!filtroCampoEstudio || !seccionCalificacionesFiltros) return;

    if (!examenes || !examenes.length) {
        seccionCalificacionesFiltros.hidden = true;
        return;
    }

    const camposUnicos = Array.from(
        new Set(examenes.map((ex) => ex.nombreCampoEstudio).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "es"));

    filtroCampoEstudio.replaceChildren();
    const optTodos = document.createElement("option");
    optTodos.value = "";
    optTodos.textContent = "Todos los campos";
    filtroCampoEstudio.appendChild(optTodos);

    camposUnicos.forEach((campo) => {
        const opt = document.createElement("option");
        opt.value = campo;
        opt.textContent = campo;
        filtroCampoEstudio.appendChild(opt);
    });

    filtroCampoEstudio.value = "";
    poblarOpcionesExamenes("");
    seccionCalificacionesFiltros.hidden = false;
}

function renderizarTablaCalificaciones() {
    if (!contenedorCalificaciones) return;

    const todas = datosCalificacionesCache.examenes || [];

    if (!todas.length) {
        mostrarEstadoCalificaciones("Aún no tienes calificaciones registradas.");
        return;
    }

    const campoFiltro = filtroCampoEstudio ? filtroCampoEstudio.value : "";
    const examenFiltro = filtroNombreExamen ? filtroNombreExamen.value : "";

    const filtrados = todas.filter((ex) => {
        if (campoFiltro && ex.nombreCampoEstudio !== campoFiltro) return false;
        if (examenFiltro && ex.nombreExamen !== examenFiltro) return false;
        return true;
    });

    if (!filtrados.length) {
        mostrarEstadoCalificaciones("No hay calificaciones que coincidan con el filtro seleccionado.");
        return;
    }

    const formatearPuntaje = (valor) => {
        return typeof valor === "number" && Number.isFinite(valor)
            ? valor.toLocaleString("es-EC", { maximumFractionDigits: 2 })
            : "—";
    };

    const obtenerEstado = (estado) => {
        const estados = {
            entregado: "Entregado",
            vencido: "Vencido",
            perdido_conexion: "Perdido por desconexión",
            abandonado: "Abandonado",
            salida_pantalla: "Salida de pantalla"
        };

        return estados[estado] || "Sin estado disponible";
    };

    contenedorCalificaciones.replaceChildren();

    const contTabla = document.createElement("div");
    contTabla.className = "tabla-examenes-contenedor tabla-calificaciones-contenedor";

    const tabla = document.createElement("table");
    tabla.className = "tabla-examenes tabla-calificaciones";

    const thead = document.createElement("thead");
    const filaCab = document.createElement("tr");

    ["Examen", "Campo de estudio", "Mejor nota", "Intentos realizados / máximos", "Estado"]
        .forEach((titulo) => {
            const th = document.createElement("th");
            th.scope = "col";
            th.textContent = titulo;
            filaCab.appendChild(th);
        });

    thead.appendChild(filaCab);

    const tbody = document.createElement("tbody");

    filtrados.forEach((ex) => {
        const intentosArr = Array.isArray(ex.intentos) ? ex.intentos : [];
        const tr = document.createElement("tr");

        const tdExamen = document.createElement("td");
        tdExamen.className = "celda-titulo-examen";
        tdExamen.dataset.label = "Examen";

        const spanEx = document.createElement("span");
        spanEx.className = "titulo-examen-tabla";
        spanEx.textContent = ex.nombreExamen || "Examen";
        tdExamen.appendChild(spanEx);

        const tdCampo = document.createElement("td");
        tdCampo.className = "celda-campo-examen";
        tdCampo.dataset.label = "Campo de estudio";
        tdCampo.textContent = ex.nombreCampoEstudio || "Campo no disponible";

        const tdMejor = document.createElement("td");
        tdMejor.className = "celda-fraccion-calificacion";
        tdMejor.dataset.label = "Mejor nota";

        if (
            typeof ex.mejorPuntaje === "number" &&
            typeof ex.mejorPuntuacionMaxima === "number"
        ) {
            tdMejor.textContent =
                `${formatearPuntaje(ex.mejorPuntaje)} / ${formatearPuntaje(ex.mejorPuntuacionMaxima)}`;
        } else {
            tdMejor.textContent = "—";
        }

        const tdIntentos = document.createElement("td");
        tdIntentos.className = "celda-intentos-examen";
        tdIntentos.dataset.label = "Intentos realizados / máximos";

        const consumidos = Number.isInteger(ex.intentosConsumidos)
            ? ex.intentosConsumidos
            : intentosArr.length;

        const maximos = Number.isInteger(ex.maximoIntentos)
            ? ex.maximoIntentos
            : null;

        tdIntentos.textContent = `${consumidos} / ${maximos === null ? "No definido" : maximos}`;

        const tdEstado = document.createElement("td");
        tdEstado.dataset.label = "Estado";

        const ultimoIntento = intentosArr.length
            ? intentosArr[intentosArr.length - 1]
            : null;

        const etiquetaEstado = document.createElement("span");
        etiquetaEstado.className = "estado-examen";

        if (ultimoIntento) {
            etiquetaEstado.textContent = obtenerEstado(ultimoIntento.estado);

            if (ultimoIntento.estado === "entregado") {
                etiquetaEstado.classList.add("estado-activo");
            } else if (ultimoIntento.estado === "vencido") {
                etiquetaEstado.classList.add("estado-vencido");
            } else if (ultimoIntento.estado === "perdido_conexion") {
                etiquetaEstado.classList.add("estado-perdido_conexion");
            }
        } else {
            etiquetaEstado.textContent = "Sin intentos registrados";
            etiquetaEstado.classList.add("estado-vencido");
        }

        tdEstado.appendChild(etiquetaEstado);
        tr.append(tdExamen, tdCampo, tdMejor, tdIntentos, tdEstado);
        tbody.appendChild(tr);

        const filaHistorial = document.createElement("tr");
        filaHistorial.className = "fila-historial-calificaciones";

        const celdaHistorial = document.createElement("td");
        celdaHistorial.colSpan = 5;

        const historial = document.createElement("details");
        historial.className = "historial-intentos-calificacion";

        const resumenHistorial = document.createElement("summary");
        resumenHistorial.textContent = `Ver historial de ${intentosArr.length} intento(s)`;
        historial.appendChild(resumenHistorial);

        const listaHistorial = document.createElement("div");
        listaHistorial.className = "lista-historial-intentos";

        intentosArr.forEach((intento, indice) => {
            const bloqueIntento = document.createElement("section");
            bloqueIntento.className = "bloque-historial-intento";

            const encabezado = document.createElement("div");
            encabezado.className = "encabezado-historial-intento";

            const tituloIntento = document.createElement("strong");
            const numeroIntento = Number.isInteger(intento.numeroIntento)
                ? intento.numeroIntento
                : indice + 1;

            tituloIntento.textContent = `Intento ${numeroIntento}`;

            const estadoIntento = document.createElement("span");
            estadoIntento.className = "estado-examen";
            estadoIntento.textContent = obtenerEstado(intento.estado);

            if (intento.estado === "entregado") {
                estadoIntento.classList.add("estado-activo");
            } else if (intento.estado === "vencido") {
                estadoIntento.classList.add("estado-vencido");
            } else if (intento.estado === "perdido_conexion") {
                estadoIntento.classList.add("estado-perdido_conexion");
            }

            const notaIntento = document.createElement("span");
            notaIntento.className = "celda-fraccion-calificacion";
            notaIntento.textContent = intento.tieneCorreccionPendiente
                ? "Preguntas de corrección manual pendientes por evaluar"
                : formatearFraccionCalificacion(intento);

            encabezado.append(tituloIntento, estadoIntento, notaIntento);
            bloqueIntento.appendChild(encabezado);

            if (intento.tieneCorreccionPendiente) {
                const avisoPendiente = document.createElement("p");
                avisoPendiente.className = "texto-provisional";
                avisoPendiente.textContent =
                    "La calificación estará disponible cuando el docente evalúe las preguntas de corrección manual.";
                bloqueIntento.appendChild(avisoPendiente);
            }

            if (Array.isArray(intento.preguntas) && intento.preguntas.length) {
                const tituloDesglose = document.createElement("p");
                tituloDesglose.className = "titulo-desglose-calificacion";
                tituloDesglose.textContent = "Desglose por pregunta";

                const lista = document.createElement("ul");
                lista.className = "lista-desglose-calificacion";

                intento.preguntas.forEach((pregunta, indicePregunta) => {
                    const elemento = document.createElement("li");
                    const numero = Number.isInteger(pregunta.numero)
                        ? pregunta.numero
                        : indicePregunta + 1;

                    elemento.textContent =
                        pregunta.estadoCorreccion === "pendiente"
                            ? `Pregunta ${numero}: Pendiente de evaluación`
                            : `Pregunta ${numero}: ${formatearPuntaje(pregunta.puntuacionObtenida)} / ${formatearPuntaje(pregunta.puntuacionMaxima)}`;

                    lista.appendChild(elemento);
                });

                bloqueIntento.append(tituloDesglose, lista);
            }

            listaHistorial.appendChild(bloqueIntento);
        });

        if (!intentosArr.length) {
            const sinIntentos = document.createElement("p");
            sinIntentos.textContent = "No hay intentos disponibles para consultar.";
            listaHistorial.appendChild(sinIntentos);
        }

        historial.appendChild(listaHistorial);
        celdaHistorial.appendChild(historial);
        filaHistorial.appendChild(celdaHistorial);
        tbody.appendChild(filaHistorial);
    });

    tabla.append(thead, tbody);
    contTabla.appendChild(tabla);
    contenedorCalificaciones.appendChild(contTabla);
}
async function cargarCalificacionesEstudiante(forzar = false) {
    if (!contenedorCalificaciones) return;
    if (calificacionesCargadas && !forzar) {
        renderizarTablaCalificaciones();
        return;
    }

    const usuarioActual = authEstudiante.currentUser;
    if (!usuarioActual) {
        mostrarEstadoCalificaciones("Sesión no iniciada.");
        return;
    }

    mostrarEstadoCalificaciones("Cargando tus calificaciones...");

    try {
        const token = await usuarioActual.getIdToken();
        const respuesta = await fetch(API_CALIFICACIONES, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const datos = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok) {
            mostrarEstadoCalificaciones(
                datos.error || "No se pudieron cargar tus calificaciones."
            );
            return;
        }

        datosCalificacionesCache = {
            examenes: Array.isArray(datos.examenes) ? datos.examenes : [],
            maxIntentosColumnas: typeof datos.maxIntentosColumnas === "number" ? datos.maxIntentosColumnas : 0
        };
        calificacionesCargadas = true;

        inicializarFiltrosCalificaciones(datosCalificacionesCache.examenes);
        renderizarTablaCalificaciones();
    } catch (error) {
        console.error("Error al cargar calificaciones:", error);
        mostrarEstadoCalificaciones("Error de conexión al cargar tus calificaciones.");
    }
}

if (filtroCampoEstudio) {
    filtroCampoEstudio.addEventListener("change", () => {
        poblarOpcionesExamenes(filtroCampoEstudio.value);
        renderizarTablaCalificaciones();
    });
}

if (filtroNombreExamen) {
    filtroNombreExamen.addEventListener("change", () => {
        renderizarTablaCalificaciones();
    });
}

if (botonLimpiarFiltrosCalif) {
    botonLimpiarFiltrosCalif.addEventListener("click", () => {
        if (filtroCampoEstudio) filtroCampoEstudio.value = "";
        poblarOpcionesExamenes("");
        if (filtroNombreExamen) filtroNombreExamen.value = "";
        renderizarTablaCalificaciones();
    });
}

