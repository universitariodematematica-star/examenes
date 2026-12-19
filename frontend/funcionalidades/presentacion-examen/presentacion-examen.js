import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    authEstudiante
} from "../../configuracion/firebase/firebase-auth-estudiante.js";

import { API_BASE } from "../../configuracion/api.js";
import { crearMotorRespaldoRespuestasLocal } from "./motores/motor-respaldo-respuestas-local.js";

const API_VERIFICACION = API_BASE + "/api/estudiante/verificacion";
const API_CICLOS = API_BASE + "/api/estudiante/ciclos";

const URL_ACCESO = "../../principal/estudiante/acceso-estudiante.html";

let preguntas = [];
let indiceActual = 0;
let intervaloTemporizador = null;
let intentoVencido = false;
let tokenEstudianteActual = null;
let fechaHoraPerdidaConexion = null;
let promesaSincronizacionAutomatica = null;
let temporizadorDebounceSincronizacion = null;
let intervaloRespaldoSincronizacion = null;
let intervaloHeartbeat = null;
let promesaHeartbeat = null;
let temporizadorReintentoHeartbeat = null;
let bloqueoEdicion = false;
let modalIncidenciaEntregaAbierto = false;
let falloSincronizacion = false;
let contextoRespaldoLocal = null;
let temporizadorDebounceRespaldoLocal = null;
let promesaRespaldoLocal = Promise.resolve(true);
const motorRespaldoRespuestasLocal = crearMotorRespaldoRespuestasLocal();

const respuestas = new Map();
const revisionesRespuestas = new Map();
const respuestasPendientesEnvio = new Set();
const identificadoresOperacionesPendientes = new Map();

function generarUuidV4() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}
const preguntasParaRevisar = new Set();

const elementos = {
    numero: document.getElementById("question-number"),
    enunciado: document.getElementById("question-enunciation"),
    extra: document.getElementById("question-extra"),
    instruccion: document.getElementById("answer-instruction"),
    contenedorRespuesta: document.getElementById("answer-container"),
    botonRevisar: document.getElementById("review-button"),
    anterior: document.getElementById("previous-button"),
    siguiente: document.getElementById("next-button"),
    contadorNavegacion: document.getElementById("navigation-counter"),
    cuadricula: document.getElementById("question-grid"),
    respondidas: document.getElementById("answered-count"),
    pendientes: document.getElementById("pending-count"),
    porRevisar: document.getElementById("review-count"),
    progresoInformacion: document.getElementById("progress-information"),
    progresoRelleno: document.getElementById("progress-fill"),
    progresoPorcentaje: document.getElementById("progress-percentage"),
    progresoPendientes: document.getElementById("progress-pending"),
    titulo: document.getElementById("exam-title"),
    descripcion: document.getElementById("exam-description"),
    indicadorIntento: document.getElementById("attempt-indicator"),
    temporizador: document.querySelector(".timer-card strong"),
    mensajeTemporizador: document.querySelector(".timer-caption"),
    finalizar: document.getElementById("finish-button"),
    volverPanel: document.getElementById("back-to-panel-button"),
    estadoGuardado: document.getElementById("save-status-text")
};

function obtenerRespuestasParaRespaldoLocal() {
    return Array.from(respuestas.entries()).map(([preguntaId, respuesta]) => ({
        preguntaId,
        revisionCliente: revisionesRespuestas.get(preguntaId) || 1,
        operacionId: identificadoresOperacionesPendientes.get(preguntaId) || generarUuidV4(),
        respuesta
    }));
}

async function guardarRespaldoRespuestasLocal() {
    if (!contextoRespaldoLocal) return false;

    if (temporizadorDebounceRespaldoLocal !== null) {
        clearTimeout(temporizadorDebounceRespaldoLocal);
        temporizadorDebounceRespaldoLocal = null;
    }

    const datos = {
        ...contextoRespaldoLocal,
        respuestas: obtenerRespuestasParaRespaldoLocal()
    };

    const operacion = motorRespaldoRespuestasLocal.guardar(datos);
    promesaRespaldoLocal = operacion.catch(error => {
        console.error("No se pudo actualizar el respaldo local de respuestas:", error);
        return false;
    });

    return promesaRespaldoLocal;
}

async function restaurarRespaldoRespuestasLocal() {
    if (!contextoRespaldoLocal) return 0;

    const registro = await motorRespaldoRespuestasLocal.obtener(
        contextoRespaldoLocal
    );

    if (!registro) return 0;

    const idsPreguntas = new Set(preguntas.map(pregunta => pregunta.id));
    const idsProcesados = new Set();
    let totalRestauradas = 0;

    for (const item of registro.respuestas) {
        if (
            !item ||
            typeof item.preguntaId !== "string" ||
            !idsPreguntas.has(item.preguntaId) ||
            idsProcesados.has(item.preguntaId) ||
            !Number.isSafeInteger(item.revisionCliente) ||
            item.revisionCliente < 1 ||
            typeof item.operacionId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.operacionId) ||
            !Object.prototype.hasOwnProperty.call(item, "respuesta")
        ) {
            throw new Error("El respaldo local contiene una respuesta inválida o ajena a este examen.");
        }

        idsProcesados.add(item.preguntaId);

        const respuestaSerializada = JSON.stringify(item.respuesta);
        if (
            respuestaSerializada === undefined ||
            respuestaSerializada.length > 100000
        ) {
            throw new Error("Una respuesta del respaldo local supera el tamaño permitido.");
        }

        const revisionServidor = revisionesRespuestas.get(item.preguntaId) || 0;

        if (item.revisionCliente > revisionServidor) {
            respuestas.set(item.preguntaId, item.respuesta);
            revisionesRespuestas.set(item.preguntaId, item.revisionCliente);
            identificadoresOperacionesPendientes.set(item.preguntaId, item.operacionId);
            respuestasPendientesEnvio.add(item.preguntaId);
            totalRestauradas++;
        }
    }

    return totalRestauradas;
}

function programarRespaldoRespuestasLocal() {
    if (!contextoRespaldoLocal) return;

    if (temporizadorDebounceRespaldoLocal !== null) {
        clearTimeout(temporizadorDebounceRespaldoLocal);
    }

    temporizadorDebounceRespaldoLocal = setTimeout(() => {
        temporizadorDebounceRespaldoLocal = null;
        void guardarRespaldoRespuestasLocal();
    }, 250);
}

async function esperarRespaldoLocalAntesDeCerrar() {
    const guardado = guardarRespaldoRespuestasLocal();

    await Promise.race([
        guardado,
        new Promise(resolve => setTimeout(resolve, 750))
    ]);
}

function normalizarTipo(tipo) {
    return String(tipo || "")
        .toLowerCase()
        .replace(/_/g, "-");
}

function obtenerTipo(pregunta) {
    return normalizarTipo(
        pregunta.tipo || pregunta.pregunta?.tipo
    );
}

function obtenerContenido(pregunta) {
    return pregunta.pregunta || {};
}

function crearElemento(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);

    if (clase) {
        elemento.className = clase;
    }

    if (texto !== undefined) {
        elemento.textContent = texto;
    }

    return elemento;
}

function obtenerIdOpcion(pregunta, opcion) {
    if (typeof opcion.id !== "string" || !opcion.id.trim()) {
        throw new Error(
            `La opci�n de la pregunta ${pregunta.id} no tiene un identificador v�lido.`
        );
    }

    return opcion.id;
}

function tieneRespuesta(valor) {
    if (valor === undefined || valor === null) {
        return false;
    }

    if (typeof valor === "string") {
        return valor.trim().length > 0;
    }

    if (Array.isArray(valor)) {
        return valor.length > 0;
    }

    if (typeof valor === "object") {
        const valores = Object.values(valor);

        return valores.length > 0 &&
            valores.every(valor => String(valor ?? "").trim() !== "");
    }

    return false;
}

function actualizarEstadoGuardado() {
    const etiqueta = elementos.estadoGuardado;
    if (!etiqueta) return;

    const indicador = etiqueta.parentElement;
    indicador.classList.remove("is-pending", "is-error", "is-offline");

    if (respuestasPendientesEnvio.size === 0) {
        etiqueta.textContent = "Respuestas guardadas";
        return;
    }

    if (!navigator.onLine) {
        indicador.classList.add("is-offline");
        etiqueta.textContent = "Sin conexión · cambios pendientes";
        return;
    }

    if (falloSincronizacion) {
        indicador.classList.add("is-error");
        etiqueta.textContent = "No se pudo confirmar el guardado";
        return;
    }

    indicador.classList.add("is-pending");
    etiqueta.textContent = "Guardando respuestas...";
}

function guardarRespuesta(idPregunta, respuesta) {
    if (bloqueoEdicion || intentoVencido || intentoEntregadoNormalmente) return;

    falloSincronizacion = false;
    respuestas.set(idPregunta, respuesta);
    const revAnterior = revisionesRespuestas.get(idPregunta) || 0;
    revisionesRespuestas.set(idPregunta, revAnterior + 1);
    identificadoresOperacionesPendientes.set(idPregunta, generarUuidV4());
    respuestasPendientesEnvio.add(idPregunta);
    programarRespaldoRespuestasLocal();
    actualizarEstadoGuardado();
    actualizarResumen();
    actualizarcuadricula();

    if (temporizadorDebounceSincronizacion !== null) {
        clearTimeout(temporizadorDebounceSincronizacion);
    }

    temporizadorDebounceSincronizacion = setTimeout(() => {
        temporizadorDebounceSincronizacion = null;
        const promesa = sincronizarAlRecuperarConexion();
        if (promesa) void promesa.catch(() => {});
    }, 700);
}

async function fetchConTiempoLimite(url, opciones, tiempoLimiteMs = 4000) {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), tiempoLimiteMs);

    try {
        const respuesta = await fetch(url, {
            ...opciones,
            signal: controlador.signal
        });
        const contenido = await respuesta.text();

        return {
            ok: respuesta.ok,
            status: respuesta.status,
            json: async () => JSON.parse(contenido)
        };
    } catch (error) {
        if (controlador.signal.aborted) {
            throw new Error("La solicitud de sincronización excedió el tiempo de espera.");
        }
        throw error;
    } finally {
        clearTimeout(temporizador);
    }
}

async function ejecutarSincronizacionRespuestasPendientes(cicloId, intentoId, token) {
    const urlRespuestas = `${API_CICLOS}/${encodeURIComponent(cicloId)}/intentos/${encodeURIComponent(intentoId)}/respuestas`;
    const tamanoLote = 50;
    let rondas = 0;

    while (respuestasPendientesEnvio.size > 0) {
        if (++rondas > 5) {
            throw new Error("No se pudo confirmar el guardado de todas las respuestas. Conservamos las respuestas pendientes; vuelve a intentarlo.");
        }

        const pendientes = Array.from(respuestasPendientesEnvio).filter(idPregunta =>
            respuestas.has(idPregunta)
        );
        if (pendientes.length === 0) break;

        for (let i = 0; i < pendientes.length; i += tamanoLote) {
            const loteIds = pendientes.slice(i, i + tamanoLote);
            const operaciones = loteIds.map(preguntaId => {
                let operacionId = identificadoresOperacionesPendientes.get(preguntaId);
                if (!operacionId) {
                    operacionId = generarUuidV4();
                    identificadoresOperacionesPendientes.set(preguntaId, operacionId);
                }

                return {
                    preguntaId,
                    revisionCliente: revisionesRespuestas.get(preguntaId) || 1,
                    operacionId,
                    respuesta: respuestas.get(preguntaId)
                };
            });

            const resPut = await fetchConTiempoLimite(urlRespuestas, {
                method: "PUT",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ operaciones })
            });
            const dataPut = await resPut.json().catch(() => ({}));

            if (!resPut.ok) {
                throw new Error(dataPut.error || `No se pudieron guardar las respuestas (HTTP ${resPut.status}).`);
            }
            if (!Array.isArray(dataPut.resultados)) {
                throw new Error("El servidor no devolvió la confirmación individual de las respuestas.");
            }

            const resultados = new Map(dataPut.resultados.map(item => [item.preguntaId, item]));
            const obsoletas = [];

            for (const operacion of operaciones) {
                const resultado = resultados.get(operacion.preguntaId);
                if (!resultado || resultado.revisionCliente !== operacion.revisionCliente ||
                    !["sincronizada", "confirmada", "obsoleta"].includes(resultado.estado)) {
                    throw new Error(`El servidor no confirmó el guardado de la pregunta ${operacion.preguntaId}.`);
                }

                if (resultado.estado === "obsoleta") {
                    obsoletas.push(operacion.preguntaId);
                } else if (revisionesRespuestas.get(operacion.preguntaId) === operacion.revisionCliente) {
                    respuestasPendientesEnvio.delete(operacion.preguntaId);
                    identificadoresOperacionesPendientes.delete(operacion.preguntaId);
                }
            }

            if (obsoletas.length > 0) {
                const resGet = await fetchConTiempoLimite(urlRespuestas, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` }
                });
                const dataGet = await resGet.json().catch(() => ({}));
                if (!resGet.ok || !Array.isArray(dataGet.respuestas)) {
                    throw new Error("No se pudo reconciliar una respuesta modificada desde otra sesión. Las respuestas locales siguen pendientes.");
                }

                const servidor = new Map(dataGet.respuestas.map(item => [item.preguntaId, item]));
                for (const preguntaId of obsoletas) {
                    const revisionServidor = Number(servidor.get(preguntaId)?.revisionCliente) || 0;
                    const revisionLocal = revisionesRespuestas.get(preguntaId) || 1;
                    const nuevaRevision = Math.max(revisionLocal, revisionServidor + 1);
                    if (nuevaRevision !== revisionLocal) {
                        revisionesRespuestas.set(preguntaId, nuevaRevision);
                        identificadoresOperacionesPendientes.set(preguntaId, generarUuidV4());
                    }
                    respuestasPendientesEnvio.add(preguntaId);
                }
            }
        }
    }
}

function sincronizarRespuestasPendientes(cicloId, intentoId, token) {
    if (promesaSincronizacionAutomatica) return promesaSincronizacionAutomatica;

    const promesa = ejecutarSincronizacionRespuestasPendientes(cicloId, intentoId, token);
    promesaSincronizacionAutomatica = promesa;
    promesa.then(
        () => {
            falloSincronizacion = false;
            actualizarEstadoGuardado();
        },
        () => {
            falloSincronizacion = true;
            actualizarEstadoGuardado();
        }
    );
    promesa.finally(() => {
        if (promesaSincronizacionAutomatica === promesa) {
            promesaSincronizacionAutomatica = null;
        }
    }).catch(() => {});
    return promesa;
}
function sincronizarAlRecuperarConexion() {
    if (
        !navigator.onLine ||
        intentoVencido ||
        intentoEntregadoNormalmente ||
        elementos.finalizar?.disabled
    ) {
        return null;
    }

    if (respuestasPendientesEnvio.size === 0) {
        fechaHoraPerdidaConexion = null;
        return null;
    }

    if (promesaSincronizacionAutomatica) {
        return promesaSincronizacionAutomatica;
    }

    const cicloId = window.cicloExamenActual?.cicloId;
    const intentoId = window.intentoExamenActual?.intentoId;

    if (!cicloId || !intentoId || !tokenEstudianteActual) {
        return null;
    }

    const promesa = sincronizarRespuestasPendientes(
        cicloId,
        intentoId,
        tokenEstudianteActual
    );

    promesaSincronizacionAutomatica = promesa;

    promesa.then(
        () => {
            if (respuestasPendientesEnvio.size === 0) {
                fechaHoraPerdidaConexion = null;
                console.log("Respuestas pendientes sincronizadas al recuperar la conexión.");
            }
        },
        error => {
            console.error(
                "No se pudieron sincronizar las respuestas al recuperar la conexión:",
                error
            );
        }
    ).finally(() => {
        if (promesaSincronizacionAutomatica === promesa) {
            promesaSincronizacionAutomatica = null;
        }
    });

    return promesa;
}

function mostrarModalEntregaNoConfirmada(cicloId, intentoId) {
    if (modalIncidenciaEntregaAbierto) return;

    modalIncidenciaEntregaAbierto = true;

    if (!navigator.onLine && !fechaHoraPerdidaConexion) {
        fechaHoraPerdidaConexion = new Date().toISOString();
    }

    const fechaHora = fechaHoraPerdidaConexion || new Date().toISOString();
    const fecha = new Date(fechaHora);

    const fechaTexto = Number.isNaN(fecha.getTime())
        ? fechaHora
        : fecha.toLocaleString("es-EC");

    const detalleProblema = !navigator.onLine
        ? "No se detectó conexión a internet al intentar completar la entrega."
        : "El sistema no pudo confirmar la recepción del examen. Puede tratarse de un problema temporal de comunicación o del servidor.";

    const overlay = document.createElement("div");
    overlay.className = "exam-modal-overlay";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");

    const caja = document.createElement("div");
    caja.className = "exam-modal-card exam-modal-card--wide";

    const titulo = document.createElement("h3");
    titulo.className = "exam-modal-title exam-modal-title--alert";
    titulo.id = "titulo-modal-entrega-no-confirmada";
    titulo.textContent = "No se pudo confirmar la entrega";

    overlay.setAttribute("aria-labelledby", titulo.id);

    const texto = crearElemento(
        "p",
        "exam-modal-text",
        detalleProblema
    );

    const instrucciones = crearElemento(
        "p",
        "exam-modal-intro",
        "Toma una captura de pantalla de este aviso desde tu computadora o una fotografía con tu teléfono. Envía la imagen a tu docente, preferiblemente por WhatsApp. También puedes utilizar el correo electrónico. No cierres este aviso antes de guardar la evidencia."
    );

    const lista = document.createElement("ul");
    lista.className = "exam-modal-list";

    const datos = [
        ["ID del ciclo", cicloId || "No disponible"],
        ["ID del intento", intentoId || "No disponible"],
        ["Fecha y hora de detección del problema", fechaTexto]
    ];

    datos.forEach(([etiqueta, valor]) => {
        const elemento = document.createElement("li");

        const nombre = document.createElement("strong");
        nombre.textContent = `${etiqueta}: `;

        const contenido = document.createElement("span");
        contenido.textContent = String(valor);
        contenido.style.overflowWrap = "anywhere";

        elemento.append(nombre, contenido);
        lista.appendChild(elemento);
    });

    const acciones = document.createElement("div");
    acciones.className = "exam-modal-actions";

    const botonCerrar = document.createElement("button");
    botonCerrar.type = "button";
    botonCerrar.className = "exam-modal-btn exam-modal-btn--primary";
    botonCerrar.textContent = "Cerrar aviso";

    botonCerrar.addEventListener("click", () => {
        modalIncidenciaEntregaAbierto = false;
        overlay.remove();
    });

    acciones.appendChild(botonCerrar);

    const contenedorQR = document.createElement("div");
    contenedorQR.className = "exam-qr-container";

    const tituloQR = crearElemento(
        "p",
        "exam-qr-title",
        "Tarjeta de identificación del intento"
    );

    const ayudaQR = crearElemento(
        "p",
        "exam-qr-help",
        "Haz clic en la tarjeta para descargarla como imagen PNG y envíala a tu docente por WhatsApp o correo electrónico."
    );

    try {
        if (
            typeof window.qrcode !== "function" ||
            !cicloId ||
            !intentoId
        ) {
            throw new Error("No están disponibles los datos para generar el QR.");
        }

        const contenidoQR = JSON.stringify({
            aplicacion: "constructor-examenes",
            tipo: "intento",
            version: 1,
            cicloId: String(cicloId),
            intentoId: String(intentoId)
        });

        const codigoQR = window.qrcode(0, "H");
        codigoQR.addData(contenidoQR);
        codigoQR.make();

        const lienzo = document.createElement("canvas");
        lienzo.width = 1000;
        lienzo.height = 1300;

        const contexto = lienzo.getContext("2d");

        if (!contexto) {
            throw new Error("No se pudo preparar la imagen de identificación.");
        }

        contexto.fillStyle = "#FFFFFF";
        contexto.fillRect(0, 0, 1000, 1300);

        contexto.strokeStyle = "#D5DFEB";
        contexto.lineWidth = 3;
        contexto.strokeRect(2, 2, 996, 1296);

        contexto.fillStyle = "#17365D";
        contexto.fillRect(0, 0, 1000, 180);

        contexto.fillStyle = "#6FA5E8";
        contexto.fillRect(0, 180, 1000, 10);

        contexto.textAlign = "center";
        contexto.textBaseline = "middle";

        contexto.fillStyle = "#FFFFFF";
        contexto.font = "bold 42px Arial, sans-serif";
        contexto.fillText("CONSTRUCTOR DE EXÁMENES", 500, 75);

        contexto.fillStyle = "#DCE8F7";
        contexto.font = "22px Arial, sans-serif";
        contexto.fillText("IDENTIFICACIÓN DIGITAL", 500, 130);

        contexto.fillStyle = "#17365D";
        contexto.font = "bold 34px Arial, sans-serif";
        contexto.fillText("IDENTIFICACIÓN DEL INTENTO", 500, 270);

        contexto.fillStyle = "#52657D";
        contexto.font = "22px Arial, sans-serif";
        contexto.fillText("Código QR para identificar una incidencia de entrega", 500, 320);

        contexto.fillStyle = "#FFFFFF";
        contexto.fillRect(115, 390, 770, 700);

        contexto.strokeStyle = "#D5DFEB";
        contexto.lineWidth = 2;
        contexto.strokeRect(115, 390, 770, 700);

        const cantidadModulos = codigoQR.getModuleCount();
        const margenModulos = 4;
        const tamanoModulo = Math.floor(
            640 / (cantidadModulos + margenModulos * 2)
        );

        if (tamanoModulo < 1) {
            throw new Error("El código QR tiene dimensiones no válidas.");
        }

        const tamanoTotal = (
            cantidadModulos + margenModulos * 2
        ) * tamanoModulo;

        const inicioX = Math.floor((1000 - tamanoTotal) / 2);
        const inicioY = 390 + Math.floor((700 - tamanoTotal) / 2);

        contexto.fillStyle = "#FFFFFF";
        contexto.fillRect(inicioX, inicioY, tamanoTotal, tamanoTotal);

        contexto.fillStyle = "#000000";

        for (let fila = 0; fila < cantidadModulos; fila++) {
            for (let columna = 0; columna < cantidadModulos; columna++) {
                if (codigoQR.isDark(fila, columna)) {
                    contexto.fillRect(
                        inicioX + (columna + margenModulos) * tamanoModulo,
                        inicioY + (fila + margenModulos) * tamanoModulo,
                        tamanoModulo,
                        tamanoModulo
                    );
                }
            }
        }

        contexto.fillStyle = "#D5DFEB";
        contexto.fillRect(100, 1130, 800, 2);

        contexto.fillStyle = "#17365D";
        contexto.font = "bold 25px Arial, sans-serif";
        contexto.fillText("ENVÍA ESTA IMAGEN A TU DOCENTE", 500, 1180);

        contexto.fillStyle = "#52657D";
        contexto.font = "22px Arial, sans-serif";
        contexto.fillText("Por WhatsApp o correo electrónico", 500, 1225);

        contexto.fillStyle = "#7A8797";
        contexto.font = "17px Arial, sans-serif";
        contexto.fillText("Conserva esta tarjeta como evidencia de identificación del intento.", 500, 1265);

        const imagenPNG = lienzo.toDataURL("image/png");

        const imagenQR = document.createElement("img");
        imagenQR.className = "exam-qr-image";
        imagenQR.alt = "Tarjeta institucional con el código QR de identificación del intento";
        imagenQR.src = imagenPNG;
        imagenQR.decoding = "sync";

        const enlaceDescargaQR = document.createElement("a");
        enlaceDescargaQR.className = "exam-qr-download";
        enlaceDescargaQR.href = imagenPNG;
        enlaceDescargaQR.download = `identificacion-intento-${String(cicloId)}-${String(intentoId)}.png`;
        enlaceDescargaQR.title = "Descargar tarjeta de identificación como imagen PNG";
        enlaceDescargaQR.setAttribute("aria-label", "Descargar tarjeta de identificación como imagen PNG");
        enlaceDescargaQR.appendChild(imagenQR);

        contenedorQR.append(
            tituloQR,
            enlaceDescargaQR,
            ayudaQR
        );

    } catch (error) {
        console.error("Error al generar el QR del intento:", error);

        const errorQR = crearElemento(
            "p",
            "exam-qr-error",
            "No se pudo generar el código QR. Conserva los identificadores que aparecen en este aviso."
        );

        contenedorQR.append(
            tituloQR,
            errorQR,
            ayudaQR
        );
    }
    caja.append(
        titulo,
        texto,
        instrucciones,
        lista,
        contenedorQR,
        acciones
    );

    overlay.appendChild(caja);
    document.body.appendChild(overlay);

    botonCerrar.focus();
}

function crearOpcion(pregunta, opcion, tipoControl, seleccionada, alCambiar) {
    const etiqueta = crearElemento("label", "answer-option");
    const entrada = document.createElement("input");

    entrada.type = tipoControl;
    entrada.name = `respuesta-${pregunta.id}`;

    const idOpcion = obtenerIdOpcion(pregunta, opcion);

    entrada.value = idOpcion;
    entrada.checked = seleccionada;

    const letra = crearElemento(
        "span",
        "option-letter",
        opcion.letra || ""
    );

    const texto = crearElemento(
        "span",
        "option-text",
        opcion.texto || ""
    );

    if (!opcion.letra) {
        letra.hidden = true;
    }

    if (seleccionada) {
        etiqueta.classList.add("selected");
    }

    entrada.addEventListener("change", () => {
        if (tipoControl === "radio") {
            etiqueta.parentElement
                .querySelectorAll(".answer-option")
                .forEach(elemento => elemento.classList.remove("selected"));
        }

        if (entrada.checked) {
            etiqueta.classList.add("selected");
        } else {
            etiqueta.classList.remove("selected");
        }

        alCambiar(idOpcion);
    });

    etiqueta.append(entrada, letra, texto);

    return etiqueta;
}

function renderizarSeleccion(pregunta, contenido, multiple = false) {
    const opciones = Array.isArray(contenido.opciones)
        ? contenido.opciones
        : [];

    const respuestaActual = respuestas.get(pregunta.id);
    const seleccionadas = multiple
        ? (Array.isArray(respuestaActual) ? respuestaActual : [])
        : [];

    elementos.instruccion.textContent = multiple
        ? "Selecciona todas las respuestas que correspondan."
        : "Selecciona una sola respuesta.";

    opciones.forEach(opcion => {
        const idOpcion = obtenerIdOpcion(pregunta, opcion);

        const seleccionada = multiple
            ? seleccionadas.includes(idOpcion)
            : respuestaActual === idOpcion;

        const etiqueta = crearOpcion(
            pregunta,
            opcion,
            multiple ? "checkbox" : "radio",
            seleccionada,
            idSeleccionado => {
                if (multiple) {
                    const actuales = new Set(
                        respuestas.get(pregunta.id) || []
                    );

                    if (actuales.has(idSeleccionado)) {
                        actuales.delete(idSeleccionado);
                    } else {
                        actuales.add(idSeleccionado);
                    }

                    guardarRespuesta(
                        pregunta.id,
                        Array.from(actuales)
                    );
                } else {
                    guardarRespuesta(pregunta.id, idSeleccionado);
                }
            }
        );

        elementos.contenedorRespuesta.appendChild(etiqueta);
    });
}

function renderizarVerdaderoFalso(pregunta) {
    elementos.instruccion.textContent =
        "Indica si el enunciado es verdadero o falso.";

    const opciones = [
        { letra: "", texto: "Verdadero" },
        { letra: "", texto: "Falso" }
    ];

    opciones.forEach(opcion => {
        const idOpcion = opcion.texto.toLowerCase();

        const etiqueta = crearElemento("label", "answer-option");
        const entrada = document.createElement("input");

        entrada.type = "radio";
        entrada.name = `respuesta-${pregunta.id}`;
        entrada.value = idOpcion;
        entrada.checked = respuestas.get(pregunta.id) === idOpcion;

        const texto = crearElemento(
            "span",
            "option-text",
            opcion.texto
        );

        if (entrada.checked) {
            etiqueta.classList.add("selected");
        }

        entrada.addEventListener("change", () => {
            etiqueta.parentElement
                .querySelectorAll(".answer-option")
                .forEach(elemento => elemento.classList.remove("selected"));

            etiqueta.classList.add("selected");
            guardarRespuesta(pregunta.id, idOpcion);
        });

        etiqueta.append(entrada, texto);
        elementos.contenedorRespuesta.appendChild(etiqueta);
    });
}

function renderizarTextoCorto(pregunta) {
    elementos.instruccion.textContent =
        "Escribe tu respuesta en el siguiente campo.";

    const entrada = crearElemento("input", "text-answer-input campo-escritura campo-escritura--corto");

    entrada.type = "text";
    entrada.placeholder = "Escribe tu respuesta...";
    entrada.value = respuestas.get(pregunta.id) || "";

    entrada.addEventListener("input", () => {
        guardarRespuesta(pregunta.id, entrada.value);
    });

    elementos.contenedorRespuesta.appendChild(entrada);
}

function renderizarDesarrollo(pregunta, contenido) {
    elementos.instruccion.textContent =
        "Desarrolla tu respuesta en el espacio siguiente.";

    const area = crearElemento("textarea", "development-answer campo-escritura campo-escritura--desarrollo");

    area.rows = 7;
    area.placeholder = "Escribe tu respuesta...";
    area.value = respuestas.get(pregunta.id) || "";

    area.addEventListener("input", () => {
        guardarRespuesta(pregunta.id, area.value);
    });

    elementos.contenedorRespuesta.appendChild(area);
}

function renderizarCompletacionEscritura(pregunta, contenido) {
    elementos.instruccion.textContent =
        "Completa cada espacio con la respuesta correspondiente.";

    const espacios = Array.isArray(contenido.espacios)
        ? contenido.espacios
        : [];

    const respuestaActual = respuestas.get(pregunta.id) || {};

    espacios.forEach(espacio => {
        const grupo = crearElemento("div", "completion-field-group completacion-item");

        const etiqueta = crearElemento(
            "label",
            "completion-field-label",
            `Espacio ${espacio.numero}`
        );

        const entrada = crearElemento("input", "text-answer-input campo-escritura campo-escritura--corto");

        entrada.type = "text";
        entrada.placeholder = "Escribe la respuesta...";
        entrada.value = respuestaActual[espacio.numero] || "";

        entrada.addEventListener("input", () => {
            const nuevaRespuesta = {
                ...(respuestas.get(pregunta.id) || {}),
                [espacio.numero]: entrada.value
            };

            guardarRespuesta(pregunta.id, nuevaRespuesta);
        });

        grupo.append(etiqueta, entrada);
        elementos.contenedorRespuesta.appendChild(grupo);
    });
}

function renderizarPregunta() {
    if (!preguntas.length) {
        return;
    }

    const pregunta = preguntas[indiceActual];
    const contenido = obtenerContenido(pregunta);
    const tipo = obtenerTipo(pregunta);

    elementos.numero.textContent =
        `PREGUNTA ${String(indiceActual + 1).padStart(2, "0")}`;

    elementos.enunciado.textContent =
        contenido.enunciado || contenido.pregunta || "";

    elementos.extra.hidden = true;
    elementos.extra.textContent = "";

    elementos.instruccion.textContent = "";
    elementos.contenedorRespuesta.replaceChildren();

    switch (tipo) {
        case "seleccion-unica":
        case "seleccion-simple-inversa":
            renderizarSeleccion(pregunta, contenido);
            break;

        case "seleccion-multiple":
            renderizarSeleccion(pregunta, contenido, true);
            break;

        case "verdadero-falso":
            renderizarVerdaderoFalso(pregunta);
            break;

        case "completacion-opciones":
            renderizarSeleccion(pregunta, contenido);
            break;

        case "respuesta-corta":
            renderizarTextoCorto(pregunta);
            break;

        case "desarrollo":
            renderizarDesarrollo(pregunta, contenido);
            break;

        case "completacion-escritura":
            renderizarCompletacionEscritura(pregunta, contenido);
            break;

        default:
            elementos.instruccion.textContent =
                "Este tipo de pregunta no est� disponible.";
    }

    elementos.contadorNavegacion.textContent =
        `Pregunta ${indiceActual + 1} de ${preguntas.length}`;

    elementos.anterior.disabled = indiceActual === 0;
    elementos.siguiente.disabled = indiceActual === preguntas.length - 1;

    const marcada = preguntasParaRevisar.has(pregunta.id);

    elementos.botonRevisar.textContent = marcada
        ? "? Marcada para revisar"
        : "? Marcar para revisar";

    actualizarResumen();
    actualizarcuadricula();
}

function actualizarResumen() {
    const total = preguntas.length;

    let respondidas = 0;

    preguntas.forEach(pregunta => {
        if (tieneRespuesta(respuestas.get(pregunta.id))) {
            respondidas++;
        }
    });

    const pendientes = total - respondidas;
    const porcentaje = total
        ? Math.round((respondidas / total) * 100)
        : 0;

    elementos.respondidas.textContent = respondidas;
    elementos.pendientes.textContent = pendientes;
    elementos.porRevisar.textContent = preguntasParaRevisar.size;

    elementos.progresoInformacion.textContent =
        `${respondidas} de ${total} preguntas`;

    elementos.progresoPorcentaje.textContent =
        `${porcentaje} % completado`;

    elementos.progresoPendientes.textContent =
        `${pendientes} preguntas pendientes`;

    elementos.progresoRelleno.style.width = `${porcentaje}%`;
}

function actualizarcuadricula() {
    elementos.cuadricula.replaceChildren();

    preguntas.forEach((pregunta, indice) => {
        const boton = crearElemento(
            "button",
            "question-number-button",
            String(indice + 1)
        );

        boton.type = "button";

        if (tieneRespuesta(respuestas.get(pregunta.id))) {
            boton.classList.add("answered");
        }

        if (preguntasParaRevisar.has(pregunta.id)) {
            boton.classList.add("review");
        }

        if (indice === indiceActual) {
            boton.classList.add("current");
        }

        boton.addEventListener("click", () => {
            indiceActual = indice;
            renderizarPregunta();
        });

        elementos.cuadricula.appendChild(boton);
    });
}

function inicializarEventos() {
    elementos.anterior.addEventListener("click", () => {
        if (indiceActual > 0) {
            indiceActual--;
            renderizarPregunta();
        }
    });

    elementos.siguiente.addEventListener("click", () => {
        if (indiceActual < preguntas.length - 1) {
            indiceActual++;
            renderizarPregunta();
        }
    });

    elementos.botonRevisar.addEventListener("click", () => {
        const pregunta = preguntas[indiceActual];

        if (preguntasParaRevisar.has(pregunta.id)) {
            preguntasParaRevisar.delete(pregunta.id);
        } else {
            preguntasParaRevisar.add(pregunta.id);
        }

        renderizarPregunta();
    });

    elementos.volverPanel?.addEventListener("click", async () => {
        const urlPanel = "../../principal/estudiante/panel-estudiante.html";
        if (intentoVencido || intentoEntregadoNormalmente) {
            window.location.href = urlPanel;
            return;
        }
        const deseaSalir = await mostrarModalConfirmacionSalida();
        if (!deseaSalir) return;
        const cierreRegistrado = await registrarPerdidaIntento(
            "abandonado",
            "Regresaste voluntariamente al panel del estudiante."
        );

        if (cierreRegistrado) {
            window.location.href = urlPanel;
        }
    });

    elementos.finalizar.addEventListener("click", async () => {
        if (intentoVencido) return;

        const cicloId = window.cicloExamenActual?.cicloId;
        const intentoId = window.intentoExamenActual?.intentoId;

        if (!cicloId || !intentoId || !tokenEstudianteActual) {
            alert("Faltan datos de la sesi�n o del intento para finalizar el examen.");
            return;
        }

        const totalPreguntas = preguntas.length;
        let respondidasCount = 0;
        for (const pregunta of preguntas) {
            if (tieneRespuesta(respuestas.get(pregunta.id))) {
                respondidasCount++;
            }
        }
        const pendientesCount = Math.max(0, totalPreguntas - respondidasCount);

        const mensajeConfirmacion = pendientesCount > 0
            ? `Tienes ${pendientesCount} pregunta(s) pendiente(s) por responder. ¿Deseas finalizar y entregar el examen de todas formas?`
            : "¿Estás seguro de que deseas finalizar y entregar el examen? Una vez entregado no podrás modificar tus respuestas.";

        if (!window.confirm(mensajeConfirmacion)) {
            return;
        }

        bloqueoEdicion = true;
        await esperarRespaldoLocalAntesDeCerrar();
        const interfaz = document.querySelector(".exam-layout");
        if (interfaz) interfaz.inert = true;
        elementos.finalizar.disabled = true;
        const textoOriginalBoton = elementos.finalizar.textContent;
        elementos.finalizar.textContent = "Entregando...";

        try {
            if (promesaSincronizacionAutomatica) {
                try {
                    await promesaSincronizacionAutomatica;
                } catch (_) {
                    // Se realizará un nuevo intento antes de entregar.
                }
            }

            await sincronizarRespuestasPendientes(
                cicloId,
                intentoId,
                tokenEstudianteActual
            );

            if (respuestasPendientesEnvio.size > 0) {
                throw new Error("Hay respuestas que todavía no fueron confirmadas por el servidor. No se puede cerrar el intento con respuestas pendientes.");
            }

            if (navigator.onLine && respuestasPendientesEnvio.size === 0) {
                fechaHoraPerdidaConexion = null;
            }

            const urlEntrega = `${API_CICLOS}/${encodeURIComponent(cicloId)}/intentos/${encodeURIComponent(intentoId)}/entregar`;

            const respuesta = await fetch(urlEntrega, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${tokenEstudianteActual}`,
                    "Content-Type": "application/json"
                }
            });

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(
                    resultado.error || "No se pudo confirmar la entrega del examen."
                );
            }

            if (intervaloTemporizador !== null) {
                clearInterval(intervaloTemporizador);
                intervaloTemporizador = null;
            }

            intentoEntregadoNormalmente = true; bloquearInterfazExamen("Examen entregado.");

            const interfaz = document.querySelector(".exam-layout");
            if (interfaz) {
                interfaz.inert = true;
            }

            if (elementos.mensajeTemporizador) {
                elementos.mensajeTemporizador.textContent = "Examen entregado correctamente.";
            }

            elementos.finalizar.textContent = "Examen entregado";

            alert("Tu examen ha sido entregado correctamente.");

            window.location.href = "../../principal/estudiante/panel-estudiante.html";
        } catch (error) {
            console.error("Error al entregar el examen:", error);
            mostrarModalEntregaNoConfirmada(cicloId, intentoId);
            if (!intentoVencido && !intentoEntregadoNormalmente) {
                bloqueoEdicion = false;
                const interfaz = document.querySelector(".exam-layout");
                if (interfaz) interfaz.inert = false;
                elementos.finalizar.disabled = false;
                elementos.finalizar.textContent = textoOriginalBoton;
            }
        }
    });
}

let intentoEntregadoNormalmente = false;
let vigilanciaSalidaActiva = false;

function bloquearInterfazExamen(mensaje) {
    bloqueoEdicion = true;
    intentoVencido = true;
    vigilanciaSalidaActiva = false;

    if (intervaloTemporizador !== null) {
        clearInterval(intervaloTemporizador);
        intervaloTemporizador = null;
    }

    if (intervaloHeartbeat !== null) {
        clearInterval(intervaloHeartbeat);
        intervaloHeartbeat = null;
    }

    if (temporizadorReintentoHeartbeat !== null) {
        clearTimeout(temporizadorReintentoHeartbeat);
        temporizadorReintentoHeartbeat = null;
    }

    const interfaz = document.querySelector(".exam-layout");
    if (interfaz) {
        interfaz.inert = true;
    }

    if (elementos.mensajeTemporizador && mensaje) {
        elementos.mensajeTemporizador.textContent = mensaje;
    }
}

async function registrarPerdidaIntento(estado, motivoTexto) {
    if (intentoVencido || intentoEntregadoNormalmente) return false;

    const estadosPermitidos = ["abandonado", "salida_pantalla"];

    if (!estadosPermitidos.includes(estado)) {
        console.error("Estado de cierre voluntario no válido.");
        return false;
    }

    bloquearInterfazExamen(motivoTexto);
    await esperarRespaldoLocalAntesDeCerrar();

    try {
        const cicloId = window.cicloExamenActual?.cicloId;
        const intentoId = window.intentoExamenActual?.intentoId;

        if (!cicloId || !intentoId || !tokenEstudianteActual) {
            throw new Error("Faltan datos de la sesión o del intento para registrar el cierre.");
        }

        const respuesta = await fetch(
            `${API_CICLOS}/${encodeURIComponent(cicloId)}/perder-intento`,
            {
                method: "POST",
                keepalive: true,
                headers: {
                    Authorization: `Bearer ${tokenEstudianteActual}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ intentoId, estado })
            }
        );

        const resultado = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(
                resultado.error || "El servidor no pudo registrar el cierre del intento."
            );
        }

        if (resultado.estado !== estado) {
            throw new Error(
                `El servidor no confirmó el cierre solicitado. Estado recibido: ${resultado.estado || "desconocido"}.`
            );
        }

        console.log("Cierre voluntario registrado:", resultado);
        return true;

    } catch (error) {
        console.error("Error al registrar el cierre voluntario del intento:", error);
        alert(error.message);
        return false;
    }
}
let confirmacionSalidaAbierta = false;
let ignorarProximoPopstate = false;

function mostrarModalConfirmacionSalida() {
    if (confirmacionSalidaAbierta) {
        return Promise.resolve(false);
    }
    confirmacionSalidaAbierta = true;

    return new Promise((resolver) => {
        const overlay = document.createElement("div");
        overlay.className = "exam-modal-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");

        const caja = document.createElement("div");
        caja.className = "exam-modal-card";

        const titulo = document.createElement("h3");
        titulo.className = "exam-modal-title";
        titulo.textContent = "Confirmar salida del examen";

        const texto = document.createElement("p");
        texto.className = "exam-modal-text";
        texto.textContent = "Si sales de esta p?gina perder?s el intento.";

        const acciones = document.createElement("div");
        acciones.className = "exam-modal-actions";

        const btnQuedarse = document.createElement("button");
        btnQuedarse.type = "button";
        btnQuedarse.className = "exam-modal-btn exam-modal-btn--secondary";
        btnQuedarse.textContent = "Quedarte";

        const btnSalir = document.createElement("button");
        btnSalir.type = "button";
        btnSalir.className = "exam-modal-btn exam-modal-btn--danger";
        btnSalir.textContent = "Salir";

        const cerrar = (confirmado) => {
            confirmacionSalidaAbierta = false;
            overlay.remove();
            resolver(confirmado);
        };

        btnQuedarse.addEventListener("click", () => cerrar(false));
        btnSalir.addEventListener("click", () => cerrar(true));
        overlay.addEventListener("click", (ev) => {
            if (ev.target === overlay) cerrar(false);
        });

        acciones.appendChild(btnQuedarse);
        acciones.appendChild(btnSalir);
        caja.appendChild(titulo);
        caja.appendChild(texto);
        caja.appendChild(acciones);
        overlay.appendChild(caja);
        document.body.appendChild(overlay);
        btnQuedarse.focus();
    });
}
let modalAvisoPrevioActivo = false;

function mostrarModalAvisoPrevioExamen() {
    if (modalAvisoPrevioActivo) {
        return Promise.resolve(false);
    }
    modalAvisoPrevioActivo = true;

    return new Promise((resolver) => {
        const overlay = document.createElement("div");
        overlay.className = "exam-modal-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");

        const caja = document.createElement("div");
        caja.className = "exam-modal-card exam-modal-card--wide";

        const titulo = document.createElement("h3");
        titulo.className = "exam-modal-title exam-modal-title--alert";
        titulo.textContent = "Aviso importante antes de presentar el examen";

        const intro = document.createElement("p");
        intro.className = "exam-modal-intro";
        intro.textContent = "Lee estas condiciones antes de iniciar tu intento:";

        const lista = document.createElement("ul");
        lista.className = "exam-modal-list";

        const puntos = [
            "Si de cualquier forma se pierde la visibilidad del examen o cambias a otra pestaña o ventana, el examen se congela y pierdes el intento.",
            "Si sales de la página, retrocedes con el navegador o recargas el examen, también pierdes el intento.",
            "El intento puede perderse por falta o falla de conexión a internet. Asegúrate de presentar el examen en un lugar con internet constante, estable y con pocas fallas."
        ];

        puntos.forEach((textoPunto) => {
            const li = document.createElement("li");
            li.textContent = textoPunto;
            lista.appendChild(li);
        });

        const acciones = document.createElement("div");
        acciones.className = "exam-modal-actions";

        const btnCancelar = document.createElement("button");
        btnCancelar.type = "button";
        btnCancelar.className = "exam-modal-btn exam-modal-btn--secondary";
        btnCancelar.textContent = "Cancelar";

        const btnContinuar = document.createElement("button");
        btnContinuar.type = "button";
        btnContinuar.className = "exam-modal-btn exam-modal-btn--primary";
        btnContinuar.textContent = "Entiendo y comenzar";

        const cerrar = (aceptado) => {
            modalAvisoPrevioActivo = false;
            overlay.remove();
            resolver(aceptado);
        };

        btnCancelar.addEventListener("click", () => cerrar(false));
        btnContinuar.addEventListener("click", () => cerrar(true));
        overlay.addEventListener("click", (ev) => {
            if (ev.target === overlay) cerrar(false);
        });

        acciones.appendChild(btnCancelar);
        acciones.appendChild(btnContinuar);
        caja.appendChild(titulo);
        caja.appendChild(intro);
        caja.appendChild(lista);
        caja.appendChild(acciones);
        overlay.appendChild(caja);
        document.body.appendChild(overlay);
        btnContinuar.focus();
    });
}

async function renovarHeartbeat() {
    if (
        !navigator.onLine ||
        intentoVencido ||
        intentoEntregadoNormalmente ||
        !tokenEstudianteActual
    ) {
        return;
    }

    const cicloId = window.cicloExamenActual?.cicloId;
    const intentoId = window.intentoExamenActual?.intentoId;
    const fechaFin = new Date(
        window.intentoExamenActual?.fechaHoraFin
    ).getTime();

    if (!cicloId || !intentoId || !Number.isFinite(fechaFin)) return;

    // No renovar durante la gracia final: el backend debe poder recibir
    // respuestas pendientes sin que el heartbeat cierre antes el intento.
    if (Date.now() >= fechaFin - 15 * 1000) return;
    if (promesaHeartbeat) return promesaHeartbeat;

    const url = `${API_CICLOS}/${encodeURIComponent(cicloId)}/intentos/${encodeURIComponent(intentoId)}/heartbeat`;
    const promesa = (async () => {
        const respuesta = await fetchConTiempoLimite(url, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${tokenEstudianteActual}`
            }
        });
        const resultado = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            if (respuesta.status === 409) {
                bloquearInterfazExamen(
                    "El servidor cerró el intento. Conserva la evidencia y comunícate con tu docente."
                );
                mostrarModalEntregaNoConfirmada(cicloId, intentoId);
                return;
            }

            throw new Error(
                resultado.error || `No se pudo renovar la conexión (HTTP ${respuesta.status}).`
            );
        }

        if (
            resultado.estado !== "en_curso" ||
            resultado.cicloId !== cicloId ||
            resultado.intentoId !== intentoId
        ) {
            throw new Error("El servidor no confirmó la renovación de la conexión.");
        }
    })();

    promesaHeartbeat = promesa;

    try {
        await promesa;

        if (temporizadorReintentoHeartbeat !== null) {
            clearTimeout(temporizadorReintentoHeartbeat);
            temporizadorReintentoHeartbeat = null;
        }
    } catch (error) {
        console.error("No se pudo renovar el heartbeat del intento:", error);

        if (
            navigator.onLine &&
            !intentoVencido &&
            !intentoEntregadoNormalmente &&
            Date.now() < fechaFin - 15 * 1000 &&
            temporizadorReintentoHeartbeat === null
        ) {
            temporizadorReintentoHeartbeat = setTimeout(() => {
                temporizadorReintentoHeartbeat = null;
                void renovarHeartbeat();
            }, 15 * 1000);
        }
    } finally {
        if (promesaHeartbeat === promesa) {
            promesaHeartbeat = null;
        }
    }
}

function activarVigilanciaSalidaExamen() {
    if (vigilanciaSalidaActiva) return;
    vigilanciaSalidaActiva = true;

    if (!navigator.onLine && !fechaHoraPerdidaConexion) {
        fechaHoraPerdidaConexion = new Date().toISOString();
    }

    window.addEventListener("offline", () => {
        actualizarEstadoGuardado();
        if (intentoVencido || intentoEntregadoNormalmente) return;

        if (!fechaHoraPerdidaConexion) {
            fechaHoraPerdidaConexion = new Date().toISOString();
        }
    });

    window.addEventListener("online", () => {
        falloSincronizacion = false;
        actualizarEstadoGuardado();

        // Al recuperar la red, renovar primero la conexión del intento.
        void renovarHeartbeat().finally(() => {
            const promesa = sincronizarAlRecuperarConexion();
            if (promesa) void promesa.catch(() => {});
        });
    });

    // Los navegadores pueden limitar los temporizadores en segundo plano.
    // Al volver a la pestaña, renovar de inmediato el heartbeat y sincronizar
    // cualquier respuesta pendiente, sin cerrar el intento al ocultarla.
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") return;

        void renovarHeartbeat().finally(() => {
            const promesa = sincronizarAlRecuperarConexion();
            if (promesa) void promesa.catch(() => {});
        });
    });

    if (intervaloRespaldoSincronizacion !== null) {
        clearInterval(intervaloRespaldoSincronizacion);
    }

    intervaloRespaldoSincronizacion = setInterval(() => {
        const promesa = sincronizarAlRecuperarConexion();
        if (promesa) void promesa.catch(() => {});
    }, 5000);

    if (intervaloHeartbeat !== null) {
        clearInterval(intervaloHeartbeat);
    }

    intervaloHeartbeat = setInterval(() => {
        void renovarHeartbeat();
    }, 60 * 1000);

    try {
        history.pushState({ guardiaExamenActiva: true }, "", window.location.href);
    } catch (_) {
        // Ignorar si el historial restringe pushState
    }

    document.addEventListener("click", async (evento) => {
        if (intentoVencido || intentoEntregadoNormalmente || confirmacionSalidaAbierta) return;
        const enlace = evento.target instanceof Element ? evento.target.closest("a[href]") : null;
        if (!enlace) return;

        const hrefCrudo = enlace.getAttribute("href") || "";
        if (!hrefCrudo || hrefCrudo.startsWith("#") || hrefCrudo.toLowerCase().startsWith("javascript:")) {
            return;
        }
        if (enlace.target === "_blank") return;

        evento.preventDefault();
        evento.stopPropagation();

        const deseaSalir = await mostrarModalConfirmacionSalida();
        if (!deseaSalir) return;

        await registrarPerdidaIntento("salida_pantalla", "Saliste voluntariamente de la página del examen.");
        window.location.href = enlace.href;
    }, true);

    window.addEventListener("popstate", async () => {
        if (ignorarProximoPopstate) {
            ignorarProximoPopstate = false;
            return;
        }
        if (intentoVencido || intentoEntregadoNormalmente || confirmacionSalidaAbierta) return;

        try {
            history.pushState({ guardiaExamenActiva: true }, "", window.location.href);
        } catch (_) {
            // Ignorar si el historial restringe pushState
        }

        const deseaSalir = await mostrarModalConfirmacionSalida();
        if (!deseaSalir) return;

        await registrarPerdidaIntento("salida_pantalla", "Retrocediste voluntariamente desde la página del examen.");
        ignorarProximoPopstate = true;
        history.go(-2);
    });

    window.addEventListener("beforeunload", (evento) => {
        if (intentoVencido || intentoEntregadoNormalmente) return;
        evento.preventDefault();
        evento.returnValue = "";
    });


}

async function registrarVencimiento() {
    if (intentoVencido) return;

    intentoEntregadoNormalmente = true;
    bloquearInterfazExamen("Tiempo agotado. El intento ha vencido.");
    await esperarRespaldoLocalAntesDeCerrar();

    if (!navigator.onLine && !fechaHoraPerdidaConexion) {
        fechaHoraPerdidaConexion = new Date().toISOString();
    }

    const cicloId = window.cicloExamenActual?.cicloId;
    const intentoId = window.intentoExamenActual?.intentoId;
    const errores = [];

    if (!cicloId || !intentoId || !tokenEstudianteActual) {
        errores.push(
            new Error("Faltan datos para registrar el vencimiento.")
        );
    } else {
        if (promesaSincronizacionAutomatica) {
            try {
                await promesaSincronizacionAutomatica;
            } catch (error) {
                console.error(
                    "Falló la sincronización automática previa al vencimiento:",
                    error
                );
            }
        }

        const fechaFin = new Date(
            window.intentoExamenActual?.fechaHoraFin
        ).getTime();
        const limiteGracia = Number.isFinite(fechaFin)
            ? fechaFin + 15 * 1000
            : Date.now();

        // Mantener el intento abierto mientras se reintenta sincronizar
        // dentro de la gracia técnica; la interfaz ya está bloqueada.
        while (
            respuestasPendientesEnvio.size > 0 &&
            Date.now() <= limiteGracia
        ) {
            try {
                await sincronizarRespuestasPendientes(
                    cicloId,
                    intentoId,
                    tokenEstudianteActual
                );

                if (respuestasPendientesEnvio.size === 0) {
                    fechaHoraPerdidaConexion = null;
                    break;
                }
            } catch (error) {
                console.error(
                    "No se pudieron sincronizar todas las respuestas durante la gracia:",
                    error
                );
            }

            if (respuestasPendientesEnvio.size > 0 && Date.now() <= limiteGracia) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }

        if (respuestasPendientesEnvio.size > 0) {
            errores.push(
                new Error(
                    "Quedaron respuestas sin confirmar al finalizar la gracia de sincronización."
                )
            );
        }

        try {
            const respuesta = await fetch(
                `${API_CICLOS}/${encodeURIComponent(cicloId)}/vencer-intento`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${tokenEstudianteActual}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ intentoId })
                }
            );

            const resultado = await respuesta.json().catch(() => ({}));

            if (!respuesta.ok) {
                throw new Error(
                    resultado.error ||
                    "No se pudo registrar el vencimiento."
                );
            }

            console.log("Vencimiento del intento registrado:", resultado);

        } catch (error) {
            errores.push(error);
        }
    }

    if (errores.length > 0) {
        console.error(
            "No se pudo completar la sincronización o el registro del vencimiento:",
            errores
        );

        mostrarModalEntregaNoConfirmada(cicloId, intentoId);
    }
}

function iniciarTemporizador() {
    if (intervaloTemporizador !== null) {
        clearInterval(intervaloTemporizador);
        intervaloTemporizador = null;
    }

    const fechaFin = new Date(
        window.intentoExamenActual?.fechaHoraFin
    ).getTime();

    if (!Number.isFinite(fechaFin)) {
        elementos.temporizador.textContent = "--:--";
        elementos.mensajeTemporizador.textContent =
            "No se pudo determinar el tiempo restante.";
        return;
    }

    function actualizarTemporizador() {
        const milisegundosRestantes = fechaFin - Date.now();

        const segundosRestantes = Math.max(
            0,
            Math.ceil(milisegundosRestantes / 1000)
        );

        const minutos = Math.floor(segundosRestantes / 60);
        const segundos = segundosRestantes % 60;

        elementos.temporizador.textContent =
            `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;

        if (segundosRestantes === 0) {
            void registrarVencimiento();
        } else {
            elementos.mensajeTemporizador.textContent =
                "Tiempo restante";
        }
    }

    actualizarTemporizador();

    if (fechaFin > Date.now()) {
        intervaloTemporizador = setInterval(
            actualizarTemporizador,
            1000
        );
    }
}
async function cargarExamen(usuario, token) {
    tokenEstudianteActual = token;

    const parametros = new URLSearchParams(window.location.search);
    const campoEstudioId = parametros.get("campoEstudioId");
    const examenId = parametros.get("examenId");

    if (!campoEstudioId || !examenId) {
        throw new Error(
            "No se recibieron los datos necesarios para abrir este examen."
        );
    }

    const urlCiclo =
        `${API_CICLOS}/${encodeURIComponent(campoEstudioId)}/${encodeURIComponent(examenId)}/obtener-o-crear`;

    console.time("tiempoObtenerCiclo");
    const respuestaCiclo = await fetch(urlCiclo, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    console.timeEnd("tiempoObtenerCiclo");
    const resultadoCiclo = await respuestaCiclo.json();

    if (!respuestaCiclo.ok) {
        throw new Error(
            resultadoCiclo.error ||
            "No se pudo obtener el ciclo del examen."
        );
    }

    window.cicloExamenActual = resultadoCiclo;

    console.log("Ciclo del examen obtenido:", resultadoCiclo);

    console.log("Abriendo modal aviso previo...");
    const aceptoCondiciones = await mostrarModalAvisoPrevioExamen();
    if (!aceptoCondiciones) {
        window.location.href = "../../principal/estudiante/panel-estudiante.html";
        return;
    }


    const urlInicioIntento =
        `${API_CICLOS}/${encodeURIComponent(resultadoCiclo.cicloId)}/iniciar-intento`;

    console.time("tiempoIniciarIntento");
    const respuestaInicioIntento = await fetch(urlInicioIntento, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    console.timeEnd("tiempoIniciarIntento");
    const resultadoInicioIntento = await respuestaInicioIntento.json();

    if (!respuestaInicioIntento.ok) {
        throw new Error(
            resultadoInicioIntento.error ||
            "No se pudo iniciar el intento del examen."
        );
    }

    window.intentoExamenActual = resultadoInicioIntento;

    const numeroIntento = resultadoInicioIntento.numeroIntento;
    const intentosPermitidos = resultadoInicioIntento.intentosPermitidos;

    if (elementos.indicadorIntento) {
        if (
            Number.isInteger(numeroIntento) &&
            Number.isInteger(intentosPermitidos) &&
            numeroIntento > 0 &&
            intentosPermitidos > 0
        ) {
            elementos.indicadorIntento.textContent =
                `Intento ${numeroIntento} de ${intentosPermitidos}`;
        } else {
            elementos.indicadorIntento.textContent =
                "Intento no disponible";
        }
    }

    console.log("Intento del examen iniciado o recuperado:", resultadoInicioIntento);

    const urlPreguntas =
        `${API_CICLOS}/${encodeURIComponent(resultadoCiclo.cicloId)}/preguntas`;

    console.time("tiempoCargarPreguntas");
    const respuestaPreguntas = await fetch(urlPreguntas, {
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    console.timeEnd("tiempoCargarPreguntas");
    const resultadoPreguntas = await respuestaPreguntas.json();

    if (!respuestaPreguntas.ok) {
        throw new Error(
            resultadoPreguntas.error ||
            "No se pudieron cargar las preguntas del examen."
        );
    }

    preguntas = resultadoPreguntas.preguntas || [];

    window.preguntasExamenActual = preguntas;

    console.log("Preguntas del examen cargadas:", resultadoPreguntas);

    if (!preguntas.length) {
        throw new Error("El examen no contiene preguntas disponibles.");
    }
    if (resultadoInicioIntento.recuperado === true) {
        const urlRespuestasRecuperadas =
            `${API_CICLOS}/${encodeURIComponent(resultadoCiclo.cicloId)}/intentos/${encodeURIComponent(resultadoInicioIntento.intentoId)}/respuestas`;

        const respuestaRecuperacion = await fetch(urlRespuestasRecuperadas, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const resultadoRecuperacion = await respuestaRecuperacion.json().catch(() => ({}));

        if (!respuestaRecuperacion.ok) {
            throw new Error(
                resultadoRecuperacion.error ||
                `No se pudieron recuperar las respuestas (HTTP ${respuestaRecuperacion.status}).`
            );
        }

        if (
            resultadoRecuperacion.estado !== "correcto" ||
            resultadoRecuperacion.cicloId !== resultadoCiclo.cicloId ||
            resultadoRecuperacion.intentoId !== resultadoInicioIntento.intentoId ||
            !Array.isArray(resultadoRecuperacion.respuestas)
        ) {
            throw new Error("La información recuperada del intento no tiene un formato válido.");
        }

        const idsPreguntas = new Set(preguntas.map(pregunta => pregunta.id));
        const idsRecuperados = new Set();

        for (const item of resultadoRecuperacion.respuestas) {
            if (
                !item ||
                typeof item.preguntaId !== "string" ||
                !idsPreguntas.has(item.preguntaId) ||
                idsRecuperados.has(item.preguntaId) ||
                !Object.prototype.hasOwnProperty.call(item, "respuesta") ||
                !Number.isSafeInteger(item.revisionCliente) ||
                item.revisionCliente < 1
            ) {
                throw new Error("Se encontró una respuesta recuperada inválida. No se puede continuar el examen de forma segura.");
            }

            idsRecuperados.add(item.preguntaId);
            respuestas.set(item.preguntaId, item.respuesta);
            revisionesRespuestas.set(item.preguntaId, item.revisionCliente);
        }

        console.log(
            "Respuestas del intento recuperadas:",
            resultadoRecuperacion.totalRespuestas
        );
    }

    contextoRespaldoLocal = {
        cicloId: resultadoCiclo.cicloId,
        intentoId: resultadoInicioIntento.intentoId,
        estudianteUid: usuario.uid
    };

    let respaldoLocalLeidoCorrectamente = true;

    try {
        const totalRestauradas = await restaurarRespaldoRespuestasLocal();

        if (totalRestauradas > 0) {
            console.log(
                "Respuestas pendientes recuperadas del respaldo local:",
                totalRestauradas
            );
        }
    } catch (error) {
        respaldoLocalLeidoCorrectamente = false;
        console.error(
            "No se pudo validar o recuperar el respaldo local. Se conservarán las respuestas recibidas del servidor:",
            error
        );
    }

    if (respaldoLocalLeidoCorrectamente) {
        await guardarRespaldoRespuestasLocal();
    }

    actualizarEstadoGuardado();
    inicializarEventos();
    renderizarPregunta();
    iniciarTemporizador();
    activarVigilanciaSalidaExamen();
}

onAuthStateChanged(authEstudiante, async (usuario) => {
    if (!usuario) {
        window.location.href = URL_ACCESO;
        return;
    }

    try {
        const token = await usuario.getIdToken();

        const respuesta = await fetch(API_VERIFICACION, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!respuesta.ok) {
            throw new Error("No se pudo verificar la sesi�n.");
        }

        const resultado = await respuesta.json();

        if (resultado.estado !== "autorizado") {
            await signOut(authEstudiante);
            window.location.href = URL_ACCESO;
            return;
        }

        await cargarExamen(usuario, token);

        document.body.classList.add("exam-autorizado");

        console.log("Sesi�n del estudiante verificada.");

    } catch (error) {
        console.error("Error al preparar el examen:", error);

        alert(error.message);
    }
});




