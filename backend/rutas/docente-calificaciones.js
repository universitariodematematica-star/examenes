"use strict";

const express = require("express");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");
const { prepararCalificacionIntentoEnTransaccion, prepararCalificacionIntentoPerdido } = require("../utils/motor-preparacion-calificacion");

const router = express.Router();
const db = getFirestore(app);

function fechaISO(valor) {
    if (!valor) return null;
    const fecha = typeof valor.toDate === "function"
        ? valor.toDate()
        : valor instanceof Date
            ? valor
            : new Date(valor);
    return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function texto(valor) {
    return typeof valor === "string" ? valor : "";
}

router.get(
    "/intentos/:cicloId/:intentoId",
    verificarDocente,
    async (req, res) => {
        const cicloId = texto(req.params.cicloId).trim();
        const intentoId = texto(req.params.intentoId).trim();

        if (
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
        ) {
            return res.status(400).json({
                error: "El ID del ciclo o del intento no tiene un formato válido."
            });
        }

        try {
            const uidDocente = req.usuario.uid;

            const referenciaCiclo = db
                .collection("ciclos_examen_estudiantes")
                .doc(cicloId);

            const referenciaIntento = referenciaCiclo
                .collection("intentos")
                .doc(intentoId);

            const [cicloSnapshot, intentoSnapshot] = await Promise.all([
                referenciaCiclo.get(),
                referenciaIntento.get()
            ]);

            if (!cicloSnapshot.exists || !intentoSnapshot.exists) {
                return res.status(404).json({
                    error: "No se encontró el intento solicitado o no tienes autorización para consultarlo."
                });
            }

            const datosCiclo = cicloSnapshot.data();
            const datosIntento = intentoSnapshot.data();

            if (datosCiclo.estado === "revocado") {
                return res.status(404).json({
                    error: "No se encontró el intento solicitado o no tienes autorización para consultarlo."
                });
            }

            const fuentesSnapshot = await referenciaCiclo
                .collection("fuentes_cobertura")
                .get();

            const fuentes = fuentesSnapshot.docs.map(fuente => ({
                id: fuente.id,
                datos: fuente.data()
            }));

            if (!fuentes.length) {
                return res.status(404).json({
                    error: "No se encontró el intento solicitado o no tienes autorización para consultarlo."
                });
            }

            const idsAsignaciones = [
                ...new Set(fuentes.map(fuente => fuente.id))
            ];

            const referenciasAsignaciones = idsAsignaciones.map(id =>
                db.collection("asignaciones_examenes").doc(id)
            );

            const asignacionesSnapshot = await db.getAll(
                ...referenciasAsignaciones
            );

            const asignacionesAutorizadas = new Set(
                asignacionesSnapshot
                    .filter(documento =>
                        documento.exists &&
                        documento.data().asignadoPor === uidDocente
                    )
                    .map(documento => documento.id)
            );

            const fuentesPropias = fuentes.filter(fuente =>
                asignacionesAutorizadas.has(fuente.id)
            );

            if (!fuentesPropias.length) {
                return res.status(404).json({
                    error: "No se encontró el intento solicitado o no tienes autorización para consultarlo."
                });
            }

            const fuentePrincipal = fuentesPropias[0].datos || {};

            const todasFuentesDatos = [
                ...fuentesPropias.map(fuente => fuente.datos || {}),
                datosCiclo
            ];

            const nombreEstudiante =
                texto(fuentePrincipal.nombreEstudiante) ||
                todasFuentesDatos
                    .map(datos =>
                        texto(datos.nombreEstudiante) ||
                        texto(datos.estudianteNombre) ||
                        texto(datos.nombre)
                    )
                    .find(Boolean) || "";

            const apellidoEstudiante =
                texto(fuentePrincipal.apellidoEstudiante) ||
                todasFuentesDatos
                    .map(datos =>
                        texto(datos.apellidoEstudiante) ||
                        texto(datos.estudianteApellido) ||
                        texto(datos.apellido)
                    )
                    .find(Boolean) || "";

            return res.status(200).json({
                cicloId,
                intentoId,
                estudianteUid: texto(datosCiclo.estudianteUid),
                nombreEstudiante,
                apellidoEstudiante,
                numeroIntento: datosIntento.numeroIntento ?? null,
                estado: texto(datosIntento.estado),
                nombreCampoEstudio:
                    texto(datosCiclo.nombreCampoEstudioSnapshot) ||
                    texto(fuentePrincipal.nombreCampoEstudio),
                nombreExamen:
                    texto(datosCiclo.nombreExamenSnapshot) ||
                    texto(fuentePrincipal.nombreExamen),
                estadoCiclo: texto(datosCiclo.estado)
            });
        } catch (error) {
            console.error("Error al consultar un intento:", error);

            return res.status(500).json({
                error: "No se pudo consultar el intento solicitado."
            });
        }
    }
);
router.get("/", verificarDocente, async (req, res) => {
    const campoEstudioId = texto(req.query.campoEstudioId).trim();
    const examenId = texto(req.query.examenId).trim();
    const estudianteUid = texto(req.query.estudianteUid).trim();

    if (!campoEstudioId || !examenId) {
        return res.status(400).json({
            error: "Debes seleccionar un campo de estudio y un examen."
        });
    }

    if (
        !/^[A-Za-z0-9_-]{1,150}$/.test(campoEstudioId) ||
        !/^[A-Za-z0-9_-]{1,150}$/.test(examenId) ||
        (estudianteUid && !/^[A-Za-z0-9_-]{1,150}$/.test(estudianteUid))
    ) {
        return res.status(400).json({
            error: "Uno de los identificadores enviados no tiene un formato válido."
        });
    }

    try {
        const uidDocente = req.usuario.uid;
        const referenciaCampo = db.collection("campos_estudio").doc(campoEstudioId);
        const referenciaExamen = referenciaCampo.collection("examenes").doc(examenId);

        const [campoSnapshot, examenSnapshot] = await Promise.all([
            referenciaCampo.get(),
            referenciaExamen.get()
        ]);

        if (!campoSnapshot.exists || !examenSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio o el examen seleccionado no existe."
            });
        }

        const ciclosSnapshot = await db.collection("ciclos_examen_estudiantes")
            .where("campoEstudioId", "==", campoEstudioId)
            .get();

        const ciclos = ciclosSnapshot.docs
            .filter(documento => {
                const datos = documento.data();
                return datos.examenId === examenId &&
                    datos.estado !== "revocado" &&
                    (!estudianteUid || datos.estudianteUid === estudianteUid);
            });

        const ciclosPreparados = await Promise.all(ciclos.map(async documento => {
            const datos = documento.data();
            const fuentesSnapshot = await documento.ref
                .collection("fuentes_cobertura")
                .get();

            return {
                referencia: documento.ref,
                id: documento.id,
                datos,
                fuentes: fuentesSnapshot.docs.map(fuente => ({
                    id: fuente.id,
                    datos: fuente.data()
                }))
            };
        }));

        const idsAsignaciones = new Set();
        ciclosPreparados.forEach(ciclo => {
            ciclo.fuentes.forEach(fuente => idsAsignaciones.add(fuente.id));
        });

        const referenciasAsignaciones = Array.from(idsAsignaciones).map(id =>
            db.collection("asignaciones_examenes").doc(id)
        );

        const asignacionesSnapshot = referenciasAsignaciones.length
            ? await db.getAll(...referenciasAsignaciones)
            : [];

        const asignacionesAutorizadas = new Set(
            asignacionesSnapshot
                .filter(documento =>
                    documento.exists &&
                    documento.data().asignadoPor === uidDocente
                )
                .map(documento => documento.id)
        );

        const ciclosAutorizados = ciclosPreparados.filter(ciclo =>
            ciclo.fuentes.some(fuente => asignacionesAutorizadas.has(fuente.id))
        );

        const preguntaOriginalPorId = new Map();
        const preguntasOriginalesSnapshot = await referenciaExamen
            .collection("preguntas")
            .get();

        preguntasOriginalesSnapshot.docs.forEach(documento => {
            preguntaOriginalPorId.set(
                documento.id,
                documento.data().pregunta
            );
        });

        const resultados = await Promise.all(ciclosAutorizados.map(async ciclo => {
            const datos = ciclo.datos;
            const fuentesPropias = ciclo.fuentes.filter(fuente =>
                asignacionesAutorizadas.has(fuente.id)
            );

            const intentosSnapshot = await ciclo.referencia
                .collection("intentos")
                .get();

            const intentos = await Promise.all(intentosSnapshot.docs.map(async intentoDoc => {
                const intento = intentoDoc.data();
                const calificacionSnapshot = await intentoDoc.ref
                    .collection("calificacion")
                    .doc("resultado")
                    .get();

                const calificacion = calificacionSnapshot.exists
                    ? calificacionSnapshot.data()
                    : null;

                const preguntasIntentoSnapshot = await intentoDoc.ref
                    .collection("preguntas")
                    .get();

                const preguntasIntentoPorId = new Map(
                    preguntasIntentoSnapshot.docs.map(documento => [
                        documento.data().preguntaOriginalId,
                        documento.data().pregunta || {}
                    ])
                );

                return {
                    id: intentoDoc.id,
                    numeroIntento: intento.numeroIntento ?? null,
                    estado: texto(intento.estado),
                    fechaHoraInicio: fechaISO(intento.fechaHoraInicio),
                    fechaHoraEntrega: fechaISO(intento.fechaHoraEntrega),
                    calificacion: calificacion ? {
                        version: calificacion.version ?? 1,
                        fechaCalificacion: fechaISO(calificacion.fechaCalificacion),
                        resumen: calificacion.resumen || {},
                        preguntas: Array.isArray(calificacion.preguntas)
                            ? calificacion.preguntas.map(pregunta => {
                                const preguntaIntento = preguntasIntentoPorId.get(
                                    pregunta.preguntaOriginalId
                                ) || {};
                                const preguntaOriginal = preguntaOriginalPorId.get(
                                    pregunta.preguntaOriginalId
                                ) || {};

                                return {
                                    ...pregunta,
                                    enunciado:
                                        preguntaIntento.enunciado ??
                                        preguntaIntento.pregunta ??
                                        preguntaOriginal.enunciado ??
                                        preguntaOriginal.pregunta ??
                                        pregunta.enunciado ??
                                        "",
                                    opciones: Array.isArray(preguntaIntento.opciones)
                                        ? preguntaIntento.opciones
                                        : Array.isArray(preguntaOriginal.opciones)
                                            ? preguntaOriginal.opciones
                                            : [],
                                    criterioEvaluacion:
                                        preguntaIntento.criterioEvaluacion ??
                                        preguntaOriginal.criterioEvaluacion ??
                                        "",
                                    criteriosEvaluacion:
                                        preguntaIntento.criteriosEvaluacion ??
                                        preguntaOriginal.criteriosEvaluacion ??
                                        "",
                                    rubrica:
                                        preguntaIntento.rubrica ??
                                        preguntaOriginal.rubrica ??
                                        "",
                                    permiteCorreccionManual: pregunta.clasificacion === "manual"
                                };
                            })
                            : []
                    } : null
                };
            }));

            intentos.sort((a, b) =>
                (a.numeroIntento || 0) - (b.numeroIntento || 0)
            );

            const fuentePrincipal = fuentesPropias[0]?.datos || {};
            const todasFuentesDatos = [
                ...fuentesPropias.map(f => f.datos || {}),
                ...(ciclo.fuentes || []).map(f => f.datos || {}),
                datos || {}
            ];
            const nombreResuelto = texto(fuentePrincipal.nombreEstudiante) ||
                todasFuentesDatos.map(d => texto(d.nombreEstudiante) || texto(d.estudianteNombre) || texto(d.nombre)).find(Boolean) ||
                "";
            const apellidoResuelto = texto(fuentePrincipal.apellidoEstudiante) ||
                todasFuentesDatos.map(d => texto(d.apellidoEstudiante) || texto(d.estudianteApellido) || texto(d.apellido)).find(Boolean) ||
                "";

            return {
                cicloId: ciclo.id,
                estudianteUid: texto(datos.estudianteUid),
                nombreEstudiante: nombreResuelto,
                apellidoEstudiante: apellidoResuelto,
                nombreGrupo: texto(fuentePrincipal.nombreGrupo),
                nombreCampoEstudio: texto(datos.nombreCampoEstudioSnapshot) ||
                    texto(fuentePrincipal.nombreCampoEstudio),
                nombreExamen: texto(datos.nombreExamenSnapshot) ||
                    texto(fuentePrincipal.nombreExamen),
                estadoCiclo: texto(datos.estado),
                intentosPermitidos: datos.intentosPermitidos ?? null,
                puntuacionMaxima: datos.configuracionSnapshot?.puntuacion?.puntuacionMaxima ?? null,
                intentosConsumidos: datos.intentosConsumidos ?? 0,
                intentos
            };
        }));

        resultados.sort((a, b) => {
            const nombreA = `${a.apellidoEstudiante} ${a.nombreEstudiante}`;
            const nombreB = `${b.apellidoEstudiante} ${b.nombreEstudiante}`;
            return nombreA.localeCompare(nombreB, "es", {
                sensitivity: "base"
            });
        });

        return res.status(200).json({
            campoEstudio: {
                id: campoSnapshot.id,
                nombre: texto(campoSnapshot.data().nombre)
            },
            examen: {
                id: examenSnapshot.id,
                nombre: texto(examenSnapshot.data().nombre),
                estado: texto(examenSnapshot.data().estado)
            },
            totalEstudiantes: resultados.length,
            ciclos: resultados
        });
    } catch (error) {
        console.error("Error al consultar las calificaciones:", error);

        return res.status(500).json({
            error: "No se pudieron consultar las calificaciones."
        });
    }
});

router.post("/correccion-manual", verificarDocente, async (req, res) => {
    const cicloId = texto(req.body?.cicloId).trim();
    const intentoId = texto(req.body?.intentoId).trim();
    const preguntaId = texto(req.body?.preguntaId).trim();
    const puntaje = req.body?.puntaje;

    if (
        !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
        !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId) ||
        !/^[A-Za-z0-9_-]{1,150}$/.test(preguntaId) ||
        typeof puntaje !== "number" ||
        !Number.isFinite(puntaje) ||
        puntaje < 0
    ) {
        return res.status(400).json({
            error: "Los datos enviados para la corrección manual no son válidos."
        });
    }

    try {
        const referenciaCiclo = db
            .collection("ciclos_examen_estudiantes")
            .doc(cicloId);

        const referenciaIntento = referenciaCiclo
            .collection("intentos")
            .doc(intentoId);

        const referenciaCalificacion = referenciaIntento
            .collection("calificacion")
            .doc("resultado");

        const resultado = await db.runTransaction(async transaccion => {
            const [cicloSnapshot, intentoSnapshot, calificacionSnapshot] =
                await Promise.all([
                    transaccion.get(referenciaCiclo),
                    transaccion.get(referenciaIntento),
                    transaccion.get(referenciaCalificacion)
                ]);

            if (
                !cicloSnapshot.exists ||
                !intentoSnapshot.exists ||
                !calificacionSnapshot.exists
            ) {
                return {
                    statusCode: 404,
                    error: "No se encontró el intento o su calificación."
                };
            }

            const ciclo = cicloSnapshot.data();
            const intento = intentoSnapshot.data();
            const calificacion = calificacionSnapshot.data();

            if (ciclo.estado === "revocado") {
                return {
                    statusCode: 404,
                    error: "El ciclo no está disponible."
                };
            }

            if (!["entregado", "vencido"].includes(intento.estado)) {
                return {
                    statusCode: 409,
                    error: "Solo se pueden corregir intentos entregados o vencidos."
                };
            }

            const fuentesSnapshot = await transaccion.get(
                referenciaCiclo.collection("fuentes_cobertura")
            );

            if (fuentesSnapshot.empty) {
                return {
                    statusCode: 404,
                    error: "No tienes autorización para corregir este intento."
                };
            }

            const referenciasAsignaciones = fuentesSnapshot.docs.map(fuente =>
                db.collection("asignaciones_examenes").doc(fuente.id)
            );

            const asignacionesSnapshot = await Promise.all(
                referenciasAsignaciones.map(referencia =>
                    transaccion.get(referencia)
                )
            );

            const autorizado = asignacionesSnapshot.some(documento =>
                documento.exists &&
                documento.data().asignadoPor === req.usuario.uid
            );

            if (!autorizado) {
                return {
                    statusCode: 404,
                    error: "No tienes autorización para corregir este intento."
                };
            }

            if (!Array.isArray(calificacion.preguntas)) {
                return {
                    statusCode: 409,
                    error: "La calificación no contiene preguntas válidas."
                };
            }

            const indicePregunta = calificacion.preguntas.findIndex(
                pregunta => pregunta.preguntaId === preguntaId
            );

            if (indicePregunta === -1) {
                return {
                    statusCode: 404,
                    error: "No se encontró la pregunta en esta calificación."
                };
            }

            const preguntaObjetivo = calificacion.preguntas[indicePregunta];

            if (preguntaObjetivo.clasificacion !== "manual") {
                return {
                    statusCode: 409,
                    error: "Esta pregunta no admite corrección manual."
                };
            }

            const respuesta = preguntaObjetivo.respuesta;
            let contestada = false;

            if (preguntaObjetivo.tipo === "completacion-escritura") {
                contestada = Boolean(
                    respuesta &&
                    typeof respuesta === "object" &&
                    !Array.isArray(respuesta) &&
                    Object.values(respuesta).some(valor =>
                        typeof valor === "string" && valor.trim() !== ""
                    )
                );
            } else {
                contestada =
                    typeof respuesta === "string" &&
                    respuesta.trim() !== "";
            }

            if (!contestada || preguntaObjetivo.estadoCorreccion === "sin_respuesta") {
                return {
                    statusCode: 409,
                    error: "No se puede puntuar una pregunta sin respuesta."
                };
            }

            const puntuacionMaxima = Number(
                preguntaObjetivo.puntuacionMaxima
            );

            if (
                !Number.isFinite(puntuacionMaxima) ||
                puntuacionMaxima < 0 ||
                puntaje > puntuacionMaxima
            ) {
                return {
                    statusCode: 400,
                    error: "La puntuación debe estar entre cero y el máximo de la pregunta."
                };
            }

            const preguntasIntentoSnapshot = await transaccion.get(
                referenciaIntento.collection("preguntas")
            );

            const preguntasSnapshot = preguntasIntentoSnapshot.empty
                ? await transaccion.get(
                    referenciaCiclo.collection("preguntas")
                )
                : preguntasIntentoSnapshot;

            const preguntasOriginales = new Map(
                preguntasSnapshot.docs.map(documento => [
                    documento.data().preguntaOriginalId,
                    documento.data().pregunta || {}
                ])
            );

            const preguntasActualizadas = calificacion.preguntas.map(
                (pregunta, indice) => {
                    if (indice !== indicePregunta) {
                        return { ...pregunta };
                    }

                    return {
                        ...pregunta,
                        puntuacionObtenida: puntaje,
                        estadoCorreccion: "completada"
                    };
                }
            );

            let puntuacionManualMaxima = 0;
            let puntuacionManualPendiente = 0;
            let puntuacionManualObtenida = 0;

            for (const pregunta of preguntasActualizadas) {
                if (pregunta.clasificacion !== "manual") {
                    continue;
                }

                const maximo = Number(pregunta.puntuacionMaxima) || 0;
                puntuacionManualMaxima += maximo;

                if (pregunta.estadoCorreccion === "pendiente") {
                    puntuacionManualPendiente += maximo;
                } else if (pregunta.estadoCorreccion === "completada") {
                    puntuacionManualObtenida +=
                        Number(pregunta.puntuacionObtenida) || 0;
                }
            }

            const resumenAnterior = calificacion.resumen || {};

            const puntuacionAutomaticaObtenida =
                Number(resumenAnterior.puntuacionAutomaticaObtenida) || 0;

            const puntuacionAutomaticaMaxima =
                Number(resumenAnterior.puntuacionAutomaticaMaxima) || 0;

            const puntuacionMaximaTotal =
                Number(resumenAnterior.puntuacionMaxima) ||
                puntuacionAutomaticaMaxima + puntuacionManualMaxima;

            const tolerancia = Math.max(1, puntuacionMaximaTotal) * 1e-10;
            const requiereCorreccionManual =
                puntuacionManualPendiente > tolerancia;

            const resumen = {
                ...resumenAnterior,
                puntuacionMaxima: puntuacionMaximaTotal,
                puntuacionAutomaticaMaxima,
                puntuacionAutomaticaObtenida,
                puntuacionManualMaxima,
                puntuacionManualPendiente,
                puntuacionManualObtenida,
                puntuacionObtenidaProvisional:
                    puntuacionAutomaticaObtenida + puntuacionManualObtenida,
                puntuacionPendiente: puntuacionManualPendiente,
                requiereCorreccionManual,
                estadoCorreccion: requiereCorreccionManual
                    ? "pendiente"
                    : "completada"
            };

            const fechaActual = new Date();
            const version = (Number(calificacion.version) || 1) + 1;

            transaccion.update(referenciaCalificacion, {
                version,
                preguntas: preguntasActualizadas,
                resumen,
                fechaCalificacion: fechaActual,
                fechaCorreccionManual: fechaActual
            });

            const preguntasRespuesta = preguntasActualizadas.map(pregunta => {
                const preguntaOriginal = preguntasOriginales.get(
                    pregunta.preguntaOriginalId
                ) || {};

                return {
                    ...pregunta,
                    enunciado:
                        preguntaOriginal.enunciado ??
                        preguntaOriginal.pregunta ??
                        pregunta.enunciado ??
                        "",
                    opciones: Array.isArray(preguntaOriginal.opciones)
                        ? preguntaOriginal.opciones
                        : [],
                    criterioEvaluacion:
                        preguntaOriginal.criterioEvaluacion ??
                        pregunta.criterioEvaluacion ??
                        "",
                    criteriosEvaluacion:
                        preguntaOriginal.criteriosEvaluacion ??
                        pregunta.criteriosEvaluacion ??
                        "",
                    rubrica:
                        preguntaOriginal.rubrica ??
                        pregunta.rubrica ??
                        "",
                    permiteCorreccionManual:
                        pregunta.clasificacion === "manual"
                };
            });

            return {
                statusCode: 200,
                calificacion: {
                    version,
                    fechaCalificacion: fechaActual.toISOString(),
                    resumen,
                    preguntas: preguntasRespuesta
                }
            };
        });

        if (resultado.statusCode !== 200) {
            return res.status(resultado.statusCode).json({
                error: resultado.error
            });
        }

        return res.status(200).json({
            calificacion: resultado.calificacion
        });
    } catch (error) {
        console.error("Error al guardar la corrección manual:", error);

        return res.status(500).json({
            error: "No se pudo guardar la corrección manual."
        });
    }
});

router.post(
    "/intentos/:cicloId/:intentoId/perdido-conexion",
    verificarDocente,
    async (req, res) => {
        const cicloId = texto(req.params.cicloId).trim();
        const intentoId = texto(req.params.intentoId).trim();

        if (
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
        ) {
            return res.status(400).json({
                error: "El ID del ciclo o del intento no tiene un formato válido."
            });
        }

        try {
            const referenciaCiclo = db
                .collection("ciclos_examen_estudiantes")
                .doc(cicloId);

            const referenciaIntento = referenciaCiclo
                .collection("intentos")
                .doc(intentoId);

            const referenciaCalificacion = referenciaIntento
                .collection("calificacion")
                .doc("resultado");

            const resultado = await db.runTransaction(async transaccion => {
                const [
                    cicloSnapshot,
                    intentoSnapshot,
                    calificacionSnapshot
                ] = await Promise.all([
                    transaccion.get(referenciaCiclo),
                    transaccion.get(referenciaIntento),
                    transaccion.get(referenciaCalificacion)
                ]);

                if (!cicloSnapshot.exists || !intentoSnapshot.exists) {
                    return {
                        statusCode: 404,
                        error: "No se encontró el intento solicitado o no tienes autorización."
                    };
                }

                const ciclo = cicloSnapshot.data();
                const intento = intentoSnapshot.data();

                if (ciclo.estado === "revocado") {
                    return {
                        statusCode: 404,
                        error: "El ciclo no está disponible."
                    };
                }

                const fuentesSnapshot = await transaccion.get(
                    referenciaCiclo.collection("fuentes_cobertura")
                );

                if (fuentesSnapshot.empty) {
                    return {
                        statusCode: 404,
                        error: "No tienes autorización para cerrar este intento."
                    };
                }

                const referenciasAsignaciones = fuentesSnapshot.docs.map(fuente =>
                    db.collection("asignaciones_examenes").doc(fuente.id)
                );

                const asignacionesSnapshot = await Promise.all(
                    referenciasAsignaciones.map(referencia =>
                        transaccion.get(referencia)
                    )
                );

                const autorizado = asignacionesSnapshot.some(documento =>
                    documento.exists &&
                    documento.data().asignadoPor === req.usuario.uid
                );

                if (!autorizado) {
                    return {
                        statusCode: 404,
                        error: "No tienes autorización para cerrar este intento."
                    };
                }

                if (
                    intento.estado === "perdido_conexion" &&
                    calificacionSnapshot.exists
                ) {
                    return {
                        statusCode: 200,
                        estado: "perdido_conexion",
                        cicloId,
                        intentoId,
                        yaRegistrado: true
                    };
                }

                if (intento.estado !== "en_curso") {
                    return {
                        statusCode: 409,
                        error: "Solo se puede cerrar un intento que esté en curso."
                    };
                }

                if (ciclo.intentoEnCursoId !== intentoId) {
                    return {
                        statusCode: 409,
                        error: "El intento no coincide con el intento activo del ciclo."
                    };
                }

                if (calificacionSnapshot.exists) {
                    return {
                        statusCode: 409,
                        error: "El intento ya tiene una calificación registrada."
                    };
                }

                const preparado = await prepararCalificacionIntentoEnTransaccion(
                    transaccion,
                    referenciaCiclo,
                    referenciaIntento,
                    ciclo
                );

                if (!preparado.correcto) {
                    return {
                        statusCode: 409,
                        error: preparado.error ||
                            "No se pudo preparar la calificación del intento."
                    };
                }

                const documentoCalificacion =
                    prepararCalificacionIntentoPerdido(preparado);

                const ahora = FieldValue.serverTimestamp();

                transaccion.create(
                    preparado.referenciaCalificacion,
                    documentoCalificacion
                );

                transaccion.update(referenciaIntento, {
                    estado: "perdido_conexion",
                    motivoCierre: "fallo_comunicacion_entrega",
                    fechaHoraCierre: ahora,
                    fechaUltimaActualizacion: ahora
                });

                transaccion.update(referenciaCiclo, {
                    intentoEnCursoId: null,
                    fechaUltimaActualizacion: ahora
                });

                return {
                    statusCode: 200,
                    estado: "perdido_conexion",
                    cicloId,
                    intentoId,
                    yaRegistrado: false
                };
            });

            if (resultado.error) {
                return res.status(resultado.statusCode).json({
                    error: resultado.error
                });
            }

            return res.status(resultado.statusCode).json(resultado);

        } catch (error) {
            console.error("Error al cerrar intento por pérdida de conexión:", error);

            return res.status(500).json({
                error: "No se pudo cerrar el intento por pérdida de conexión."
            });
        }
    }
);
module.exports = router;