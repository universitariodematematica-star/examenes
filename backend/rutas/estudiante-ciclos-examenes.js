﻿const express = require("express");
const crypto = require("crypto");
const {
    getFirestore,
    FieldValue,
    Timestamp
} = require("firebase-admin/firestore");

const { app } = require("../firebase-admin");
const verificarEstudiante = require("../middleware/verificar-estudiante");
const { obtenerPreguntasSeleccionadas, aleatorizarOpciones } = require("../utils/motor-seleccion-preguntas");
const { validarRespuestaEstructural } = require("../utils/motor-validacion-respuestas");
const { prepararPreguntaEstudiante } = require("../utils/motor-preparacion-pregunta-estudiante");
const { convertirFecha } = require("../utils/motor-conversion-fechas");
const { evaluarEstadoIntento } = require("../utils/motor-evaluacion-estado-intento");

const router = express.Router();
const db = getFirestore(app);

const referenciaCoordinacionGlobal = db
    .collection("coordinacion_asignaciones_examenes")
    .doc("global");

const coleccionCiclos = db.collection("ciclos_examen_estudiantes");
const coleccionCiclosActivos = db.collection("ciclos_examen_activos");



// Determina el estado temporal de un intento usando fechas del servidor.
// Cierra un intento dentro de una transacción Firestore.
// Todas las lecturas deben haberse completado antes de invocarla.
async function cerrarIntentoEnTransaccion(
    transaccion,
    referenciaCiclo,
    referenciaIntento,
    datosCiclo,
    datosIntento,
    ahora
) {
    if (
        !transaccion ||
        !referenciaCiclo ||
        !referenciaIntento ||
        !datosCiclo ||
        !datosIntento
    ) {
        return { cerrado: false, motivo: "datos_incompletos" };
    }

    if (datosIntento.estado !== "en_curso") {
        return {
            cerrado: false,
            motivo: "intento_terminal",
            estado: datosIntento.estado
        };
    }

    if (datosCiclo.intentoEnCursoId !== referenciaIntento.id) {
        return { cerrado: false, motivo: "intento_no_activo" };
    }

    const evaluacion = evaluarEstadoIntento(datosIntento, ahora);

    if (evaluacion.estado === "fecha_invalida") {
        return { cerrado: false, motivo: "fecha_invalida" };
    }

    if (evaluacion.estado === "en_curso") {
        return {
            cerrado: false,
            motivo: "continua_activo",
            estado: "en_curso"
        };
    }

    const preparado = await prepararCalificacionIntentoEnTransaccion(
        transaccion,
        referenciaCiclo,
        referenciaIntento,
        datosCiclo
    );

    if (!preparado.correcto) {
        return {
            cerrado: false,
            motivo: "calificacion_invalida",
            error: preparado.error
        };
    }

    transaccion.create(
        preparado.referenciaCalificacion,
        preparado.documentoCalificacion
    );

    transaccion.update(referenciaIntento, {
        estado: evaluacion.estado,
        fechaUltimaActualizacion: FieldValue.serverTimestamp()
    });

    transaccion.update(referenciaCiclo, {
        intentoEnCursoId: null,
        fechaUltimaActualizacion: FieldValue.serverTimestamp()
    });

    return {
        cerrado: true,
        estado: evaluacion.estado,
        motivo: evaluacion.motivo,
        resumenCalificacion: preparado.resumen
    };
}



function fechaRespuestaParaCliente(valor) {
    const fecha = convertirFecha(valor);
    return fecha ? fecha.toISOString() : null;
}



const { prepararCalificacionIntentoEnTransaccion, prepararCalificacionIntentoPerdido } = require("../utils/motor-preparacion-calificacion");


function crearClaveCicloActivo(estudianteUid, campoEstudioId, examenId) {
    return crypto
        .createHash("sha256")
        .update(JSON.stringify([
            estudianteUid,
            campoEstudioId,
            examenId
        ]))
        .digest("hex");
}

async function examenPublicadoEnTransaccion(transaccion, ciclo) {
    if (
        typeof ciclo?.campoEstudioId !== "string" ||
        !ciclo.campoEstudioId.trim() ||
        typeof ciclo?.examenId !== "string" ||
        !ciclo.examenId.trim()
    ) {
        return false;
    }

    const referenciaExamen = db
        .collection("campos_estudio")
        .doc(ciclo.campoEstudioId)
        .collection("examenes")
        .doc(ciclo.examenId);

    const examenSnapshot = await transaccion.get(referenciaExamen);

    return (
        examenSnapshot.exists &&
        examenSnapshot.data().estado === "publicado"
    );
}



// Obtener el ciclo activo o crear uno nuevo para el estudiante.
router.post(
    "/:campoEstudioId/:examenId/obtener-o-crear",
    verificarEstudiante,
    async (req, res) => {
        const estudianteUid = req.usuario.uid;
        const { campoEstudioId, examenId } = req.params;

        if (
            !campoEstudioId ||
            !campoEstudioId.trim() ||
            !examenId ||
            !examenId.trim()
        ) {
            return res.status(400).json({
                error: "Debes proporcionar el campo de estudio y el examen."
            });
        }

        const campoId = campoEstudioId.trim();
        const examenIdLimpio = examenId.trim();

        const claveActiva = crearClaveCicloActivo(
            estudianteUid,
            campoId,
            examenIdLimpio
        );

        const referenciaIndice = coleccionCiclosActivos.doc(claveActiva);
        const nuevaReferenciaCiclo = coleccionCiclos.doc();

        const ahora = new Date();

        try {
            const resultado = await db.runTransaction(async (transaccion) => {

                // Coordinar la creaciÒ³n del ciclo con los cambios de cobertura.
                await transaccion.get(referenciaCoordinacionGlobal);

                const referenciaCampo = db
                    .collection("campos_estudio")
                    .doc(campoId);
                const referenciaExamen = referenciaCampo
                    .collection("examenes")
                    .doc(examenIdLimpio);
                const examenSnapshot = await transaccion.get(referenciaExamen);

                if (
                    !examenSnapshot.exists ||
                    examenSnapshot.data().estado !== "publicado"
                ) {
                    const error = new Error(
                        "El examen no existe o ya no está publicado."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const indiceSnapshot = await transaccion.get(referenciaIndice);

                let cicloAnteriorSnapshot = null;
                let referenciaCicloAnterior = null;

                if (
                    indiceSnapshot.exists &&
                    indiceSnapshot.data().cicloId
                ) {
                    referenciaCicloAnterior = coleccionCiclos
                        .doc(indiceSnapshot.data().cicloId);

                    cicloAnteriorSnapshot = await transaccion.get(
                        referenciaCicloAnterior
                    );
                }

                // Examinar el intento anterior antes de decidir si se
                // reutiliza o se cierra el ciclo.
                let referenciaIntentoAnterior = null;
                let intentoAnteriorVencido = false;
                let limpiarReferenciaIntentoAnterior = false;

                if (
                    cicloAnteriorSnapshot &&
                    cicloAnteriorSnapshot.exists
                ) {
                    const datosCicloAnterior = cicloAnteriorSnapshot.data();
                    if (
                        datosCicloAnterior.intentoEnCursoId !== null &&
                        datosCicloAnterior.intentoEnCursoId !== undefined &&
                        (
                            typeof datosCicloAnterior.intentoEnCursoId !== "string" ||
                            !/^[A-Za-z0-9_-]{1,150}$/.test(
                                datosCicloAnterior.intentoEnCursoId
                            )
                        )
                    ) {
                        const error = new Error(
                            "El identificador del intento en curso no es válido."
                        );
                        error.statusCode = 409;
                        throw error;
                    }
                    const fechaCaducidad = convertirFecha(
                        datosCicloAnterior.fechaCaducidad
                    );

                    if (
                        (
                            datosCicloAnterior.estado === "activo" ||
                            datosCicloAnterior.estado === "caducado"
                        ) &&
                        typeof datosCicloAnterior.intentoEnCursoId === "string" &&
                        /^[A-Za-z0-9_-]{1,150}$/.test(
                            datosCicloAnterior.intentoEnCursoId
                        )
                    ) {
                        referenciaIntentoAnterior =
                            referenciaCicloAnterior
                                .collection("intentos")
                                .doc(datosCicloAnterior.intentoEnCursoId);

                        const intentoAnteriorSnapshot =
                            await transaccion.get(referenciaIntentoAnterior);

                        if (intentoAnteriorSnapshot.exists) {
                            const datosIntentoAnterior =
                                intentoAnteriorSnapshot.data();

                            if (
                                datosIntentoAnterior.cicloId !== cicloAnteriorSnapshot.id ||
                                datosIntentoAnterior.estudianteUid !== estudianteUid
                            ) {
                                const error = new Error(
                                    "El intento asociado no pertenece al ciclo y estudiante esperados."
                                );
                                error.statusCode = 409;
                                throw error;
                            }

                            if (datosIntentoAnterior.estado === "en_curso") {
                                const fechaFinIntentoAnterior = convertirFecha(
                                    datosIntentoAnterior.fechaHoraFin
                                );

                                if (!fechaFinIntentoAnterior) {
                                    const error = new Error(
                                        "El intento anterior no tiene una fecha de vencimiento válida."
                                    );
                                    error.statusCode = 409;
                                    throw error;
                                }

                                if (
                                    fechaFinIntentoAnterior.getTime() >
                                    ahora.getTime()
                                ) {
                                    return {
                                        creado: false,
                                        recuperado: true,
                                        cicloId: cicloAnteriorSnapshot.id,
                                        numeroCiclo: datosCicloAnterior.numeroCiclo,
                                        estado: datosCicloAnterior.estado,
                                        totalPreguntas:
                                            datosCicloAnterior.totalPreguntas ?? 0
                                    };
                                }

                                intentoAnteriorVencido = true;
                            } else {
                                limpiarReferenciaIntentoAnterior = true;
                            }
                        } else {
                            limpiarReferenciaIntentoAnterior = true;
                        }
                    }

                    // Un ciclo todavía vigente se reutiliza incluso si
                    // su intento anterior ya terminó.
                    if (
                        datosCicloAnterior.estado === "activo" &&
                        fechaCaducidad &&
                        fechaCaducidad.getTime() > ahora.getTime() &&
                        (datosCicloAnterior.intentosConsumidos ?? 0) < (datosCicloAnterior.intentosPermitidos ?? 1)
                    ) {
                        if (intentoAnteriorVencido) {
                            const preparado = await prepararCalificacionIntentoEnTransaccion(
                                transaccion,
                                referenciaCicloAnterior,
                                referenciaIntentoAnterior,
                                datosCicloAnterior
                            );

                            if (!preparado.correcto) {
                                const error = new Error(preparado.error || "No se pudo preparar la calificación del intento anterior.");
                                error.statusCode = 409;
                                throw error;
                            }

                            transaccion.create(
                                preparado.referenciaCalificacion,
                                preparado.documentoCalificacion
                            );

                            transaccion.update(referenciaIntentoAnterior, {
                                estado: "vencido",
                                fechaUltimaActualizacion:
                                    FieldValue.serverTimestamp()
                            });
                        }

                        if (
                            intentoAnteriorVencido ||
                            limpiarReferenciaIntentoAnterior
                        ) {
                            transaccion.update(referenciaCicloAnterior, {
                                intentoEnCursoId: null,
                                fechaUltimaActualizacion:
                                    FieldValue.serverTimestamp()
                            });
                        }

                        return {
                            creado: false,
                            cicloId: cicloAnteriorSnapshot.id,
                            numeroCiclo: datosCicloAnterior.numeroCiclo,
                            estado: datosCicloAnterior.estado,
                            totalPreguntas:
                                datosCicloAnterior.totalPreguntas ?? 0
                        };
                    }
                }

                // Consultar las asignaciones y las membresÒ­as actuales.
                const consultaAsignaciones = db
                    .collection("asignaciones_examenes")
                    .where("estado", "==", "activa");

                const consultaMembresias = db
                    .collectionGroup("integrantes")
                    .where("uid", "==", estudianteUid);

                const [
                    asignacionesSnapshot,
                    membresiasSnapshot,
                    campoSnapshot,
                    ciclosAnterioresSnapshot,
                    exclusionesSnapshot
                ] = await Promise.all([
                    transaccion.get(consultaAsignaciones),
                    transaccion.get(consultaMembresias),
                    transaccion.get(referenciaCampo),
                    transaccion.get(
                        coleccionCiclos.where(
                            "estudianteUid",
                            "==",
                            estudianteUid
                        )
                    ),
                    transaccion.get(
                        db.collectionGroup("exclusiones")
                            .where("uid", "==", estudianteUid)
                    )
                ]);

                if (!campoSnapshot.exists) {
                    const error = new Error(
                        "El campo de estudio seleccionado no existe."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                if (
                    !examenSnapshot.exists ||
                    examenSnapshot.data().estado !== "publicado"
                ) {
                    const error = new Error(
                        "El examen no existe o no estÒ¡ publicado."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const datosCampo = campoSnapshot.data();
                const datosExamen = examenSnapshot.data();
                const configuracion = datosExamen.configuracion || {};

                const gruposMembresia = new Set();
                for (const membresia of membresiasSnapshot.docs) {
                    const refGrupo = membresia.ref.parent.parent;
                    if (refGrupo && refGrupo.parent && refGrupo.parent.id === "grupos") {
                        gruposMembresia.add(refGrupo.id);
                    }
                }

                const idsAsignacionesExcluidas = new Set(
                    exclusionesSnapshot.docs
                        .map(documento => documento.ref.parent.parent)
                        .filter(referencia => referencia !== null)
                        .map(referencia => referencia.id)
                );

                const asignacionConFechas = asignacionesSnapshot.docs
                    .find((documento) => {
                        const asig = documento.data();

                        if (asig.campoEstudioId !== campoId || asig.examenId !== examenIdLimpio) {
                            return false;
                        }
                        if (asig.tipoDestinatario === "estudiante") {
                            return asig.destinatarioId === estudianteUid;
                        }
                        if (asig.tipoDestinatario === "grupo") {
                            return (
                                gruposMembresia.has(asig.destinatarioId) &&
                                !idsAsignacionesExcluidas.has(documento.id)
                            );
                        }
                        return false;
                    })
                    ?.data() || {};

                const fechaInicioAsignacion = convertirFecha(
                    asignacionConFechas.fechaHoraInicio
                );
                const fechaInicioConfiguracion = convertirFecha(
                    configuracion.fechaHoraInicio
                );
                const fechaInicio =
                    fechaInicioAsignacion && fechaInicioConfiguracion
                        ? new Date(
                              Math.min(
                                  fechaInicioAsignacion.getTime(),
                                  fechaInicioConfiguracion.getTime()
                              )
                          )
                        : fechaInicioAsignacion || fechaInicioConfiguracion;

                const fechaFinAsignacion = convertirFecha(
                    asignacionConFechas.fechaHoraFin
                );
                const fechaFinConfiguracion = convertirFecha(
                    configuracion.fechaHoraFin
                );
                const fechaFin =
                    fechaFinAsignacion && fechaFinConfiguracion
                        ? new Date(
                              Math.max(
                                  fechaFinAsignacion.getTime(),
                                  fechaFinConfiguracion.getTime()
                              )
                          )
                        : fechaFinConfiguracion || fechaFinAsignacion;

                if (
                    !fechaInicio ||
                    !fechaFin ||
                    fechaFin.getTime() <= fechaInicio.getTime()
                ) {
                    const error = new Error(
                        "El examen no tiene una disponibilidad correctamente configurada."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (ahora.getTime() < fechaInicio.getTime()) {
                    const error = new Error(
                        "El periodo de disponibilidad del examen todavÒ­a no ha comenzado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (ahora.getTime() >= fechaFin.getTime()) {
                    const error = new Error(
                        "El periodo de disponibilidad del examen ha finalizado."
                    );
                    error.statusCode = 409;

                    if (
                        cicloAnteriorSnapshot &&
                        cicloAnteriorSnapshot.exists &&
                        datosCicloCaducado(
                            cicloAnteriorSnapshot.data(),
                            ahora
                        )
                    ) {
                        error.cerrarCicloCaducado = true;
                        error.cicloId = cicloAnteriorSnapshot.id;
                    }

                    throw error;
                }

                const intentosPermitidos =
                    asignacionConFechas.intentosPermitidos ??
                    configuracion.intentosPermitidos;

                if (
                    !Number.isInteger(intentosPermitidos) ||
                    intentosPermitidos < 1 ||
                    !Number.isInteger(configuracion.duracionMinutos) ||
                    configuracion.duracionMinutos < 1 ||
                    !configuracion.puntuacion ||
                    !configuracion.seleccionPreguntas
                ) {
                    const error = new Error(
                        "La configuraciÒ³n del examen estÒ¡ incompleta."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                // Comprobar los grupos actuales del estudiante.
                const referenciasGrupos = membresiasSnapshot.docs
                    .map(membresia => membresia.ref.parent.parent)
                    .filter(referencia =>
                        referencia &&
                        referencia.parent.id === "grupos"
                    );

                const referenciasUnicas = [
                    ...new Map(
                        referenciasGrupos.map(referencia => [
                            referencia.id,
                            referencia
                        ])
                    ).values()
                ];

                const documentosGrupos = await Promise.all(
                    referenciasUnicas.map(referencia =>
                        transaccion.get(referencia)
                    )
                );

                const gruposActivos = new Map();

                documentosGrupos.forEach(documento => {
                    if (
                        documento.exists &&
                        documento.data().estado === "activo"
                    ) {
                        gruposActivos.set(
                            documento.id,
                            documento.data()
                        );
                    }
                });

                // Identificar todas las fuentes de cobertura aplicables.
                const asignacionesAplicables = asignacionesSnapshot.docs
                    .filter(documento => {
                        const asignacion = documento.data();

                        if (
                            asignacion.campoEstudioId !== campoId ||
                            asignacion.examenId !== examenIdLimpio
                        ) {
                            return false;
                        }

                        if (asignacion.tipoDestinatario === "estudiante") {
                            return asignacion.destinatarioId === estudianteUid;
                        }

                        if (asignacion.tipoDestinatario === "grupo") {
                            return (
                                gruposActivos.has(asignacion.destinatarioId) &&
                                !idsAsignacionesExcluidas.has(documento.id)
                            );
                        }

                        return false;
                    });

                if (asignacionesAplicables.length === 0) {
                    const error = new Error(
                        "No tienes una asignaciÒ³n activa para este examen."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                // Consultar preguntas activas.
                const preguntasSnapshot = await transaccion.get(
                    referenciaExamen
                        .collection("preguntas")
                        .where("estado", "==", "activa")
                );

                const preguntasOriginales = new Map(
                    preguntasSnapshot.docs.map(documento => [
                        documento.id,
                        documento
                    ])
                );

                const idsActivos = [...preguntasOriginales.keys()];

                let idsSeleccionados;

                try {
                    idsSeleccionados = obtenerPreguntasSeleccionadas(
                        configuracion,
                        idsActivos
                    );
                } catch (error) {
                    error.statusCode = 409;
                    throw error;
                }

                // Calcular el nÒºmero del siguiente ciclo.
                const ciclosDelEstudiante = ciclosAnterioresSnapshot.docs
                    .filter(documento => {
                        const datos = documento.data();

                        return (
                            datos.campoEstudioId === campoId &&
                            datos.examenId === examenIdLimpio
                        );
                    });

                const numeroCiclo = ciclosDelEstudiante.reduce(
                    (mayor, documento) => {
                        const numero = documento.data().numeroCiclo;

                        return Number.isInteger(numero)
                            ? Math.max(mayor, numero)
                            : mayor;
                    },
                    0
                ) + 1;

                const perfil = req.perfilEstudiante || {};

                // Preparar los documentos histÒ³ricos de las fuentes.
                const fuentes = asignacionesAplicables.map(documento => {
                    const asignacion = documento.data();
                    const grupo = asignacion.tipoDestinatario === "grupo"
                        ? gruposActivos.get(asignacion.destinatarioId)
                        : null;

                    return {
                        asignacionId: documento.id,
                        tipoDestinatario: asignacion.tipoDestinatario,
                        destinatarioId: asignacion.destinatarioId,

                        estudianteUid,
                        nombreEstudiante: perfil.nombre || "",
                        apellidoEstudiante: perfil.apellido || "",

                        nombreGrupo: grupo
                            ? grupo.nombre || asignacion.nombreDestinatario || ""
                            : null,

                        nombreDestinatarioEnAsignacion:
                            asignacion.nombreDestinatario || "",

                        nombreCampoEstudio:
                            asignacion.nombreCampoEstudio ||
                            datosCampo.nombre ||
                            "",

                        nombreExamen:
                            asignacion.nombreExamen ||
                            datosExamen.nombre ||
                            "",

                        fechaAsignacion:
                            asignacion.fechaAsignacion || null,

                        fechaRegistro: FieldValue.serverTimestamp()
                    };
                });

                // Comprobar el lÒ­mite de escrituras de una transacciÒ³n.
                const totalEscrituras =
                    3 +
                    fuentes.length +
                    idsSeleccionados.length +
                    (
                        cicloAnteriorSnapshot &&
                        cicloAnteriorSnapshot.exists &&
                        datosCicloCaducado(cicloAnteriorSnapshot.data(), ahora)
                            ? 1
                            : 0
                    );

                if (totalEscrituras > 500) {
                    const error = new Error(
                        "El ciclo contiene demasiados documentos para crearse en una sola operaciÒ³n."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                transaccion.set(referenciaCoordinacionGlobal, {
                    ultimaActualizacion: FieldValue.serverTimestamp()
                }, { merge: true });
                // Si existÒ­a un ciclo vencido, cerrarlo definitivamente.
                if (
                    cicloAnteriorSnapshot &&
                    cicloAnteriorSnapshot.exists &&
                    datosCicloCaducado(cicloAnteriorSnapshot.data(), ahora)
                ) {
                    transaccion.update(referenciaCicloAnterior, {
                        estado: "caducado",
                        fechaCaducidadConfirmada: FieldValue.serverTimestamp(),
                        fechaUltimaActualizacion: FieldValue.serverTimestamp()
                    });
                }

                const preguntasCiclo = idsSeleccionados.map(
                    (preguntaId, indice) => {
                        const documentoOriginal =
                            preguntasOriginales.get(preguntaId);

                        const datosPregunta = documentoOriginal.data();

                        return {
                            id: preguntaId,
                            orden: indice + 1,
                            numeroOriginal: datosPregunta.numeroOriginal,
                            tipo: datosPregunta.tipo,
                            pregunta: datosPregunta.pregunta
                        };
                    }
                );

                const datosNuevoCiclo = {
                    estudianteUid,
                    campoEstudioId: campoId,
                    examenId: examenIdLimpio,

                    numeroCiclo,
                    estado: "activo",

                    fechaHoraInicio: null,
                    fechaHoraFin: null,

                    intentosPermitidos,
                    duracionMinutos: configuracion.duracionMinutos,
                    intentosConsumidos: 0,
                    intentoEnCursoId: null,

                    configuracionSnapshot: {
                        ...configuracion
                    },

                    nombreCampoEstudioSnapshot:
                        datosCampo.nombre || "",

                    nombreExamenSnapshot:
                        datosExamen.nombre || "",

                    preguntasIds: idsSeleccionados,
                    totalPreguntas: idsSeleccionados.length,

                    fechaCreacion: FieldValue.serverTimestamp(),
                    fechaUltimaActualizacion: FieldValue.serverTimestamp(),
                    fechaCaducidad: Timestamp.fromDate(fechaFin)
                };

                transaccion.create(
                    nuevaReferenciaCiclo,
                    datosNuevoCiclo
                );

                fuentes.forEach(fuente => {
                    const referenciaFuente = nuevaReferenciaCiclo
                        .collection("fuentes_cobertura")
                        .doc(fuente.asignacionId);

                    transaccion.create(referenciaFuente, fuente);
                });

                preguntasCiclo.forEach(pregunta => {
                    const referenciaPregunta = nuevaReferenciaCiclo
                        .collection("preguntas")
                        .doc(pregunta.id);

                    transaccion.create(referenciaPregunta, {
                        preguntaOriginalId: pregunta.id,
                        orden: pregunta.orden,
                        numeroOriginal: pregunta.numeroOriginal,
                        tipo: pregunta.tipo,
                        pregunta: pregunta.pregunta,
                        fechaCopia: FieldValue.serverTimestamp()
                    });
                });

                transaccion.set(referenciaIndice, {
                    estudianteUid,
                    campoEstudioId: campoId,
                    examenId: examenIdLimpio,
                    cicloId: nuevaReferenciaCiclo.id,
                    estado: "activo",
                    fechaActualizacion: FieldValue.serverTimestamp()
                });

                return {
                    creado: true,
                    cicloId: nuevaReferenciaCiclo.id,
                    numeroCiclo,
                    estado: "activo",
                    totalPreguntas: preguntasCiclo.length
                };
            });

            return res.status(resultado.creado ? 201 : 200).json({
                estado: "correcto",
                ...resultado
            });

        } catch (error) {
            if (error.cerrarCicloCaducado && error.cicloId) {
                try {
                    const resultadoCierre = await db.runTransaction(
                        async (transaccionCierre) => {
                            await transaccionCierre.get(
                                referenciaCoordinacionGlobal
                            );

                            const indiceActualSnapshot =
                                await transaccionCierre.get(referenciaIndice);

                            if (
                                !indiceActualSnapshot.exists ||
                                indiceActualSnapshot.data().cicloId !== error.cicloId
                            ) {
                                return { cerrado: false };
                            }

                            const referenciaCicloCaducado =
                                coleccionCiclos.doc(error.cicloId);

                            const cicloActualSnapshot =
                                await transaccionCierre.get(
                                    referenciaCicloCaducado
                                );

                            if (!cicloActualSnapshot.exists) {
                                return { cerrado: false };
                            }

                            const datosCicloActual =
                                cicloActualSnapshot.data();

                            if (
                                !datosCicloCaducado(
                                    datosCicloActual,
                                    new Date()
                                )
                            ) {
                                return { cerrado: false };
                            }

                            let referenciaIntentoCierre = null;
                            let datosIntentoCierre = null;
                            let marcarIntentoCierreVencido = false;

                            if (
                                datosCicloActual.intentoEnCursoId !== null &&
                                datosCicloActual.intentoEnCursoId !== undefined &&
                                (
                                    typeof datosCicloActual.intentoEnCursoId !== "string" ||
                                    !/^[A-Za-z0-9_-]{1,150}$/.test(
                                        datosCicloActual.intentoEnCursoId
                                    )
                                )
                            ) {
                                return {
                                    cerrado: false,
                                    punteroInvalido: true
                                };
                            }
                            if (
                                typeof datosCicloActual.intentoEnCursoId === "string" &&
                                /^[A-Za-z0-9_-]{1,150}$/.test(
                                    datosCicloActual.intentoEnCursoId
                                )
                            ) {
                                referenciaIntentoCierre =
                                    referenciaCicloCaducado
                                        .collection("intentos")
                                        .doc(datosCicloActual.intentoEnCursoId);

                                const intentoCierreSnapshot =
                                    await transaccionCierre.get(
                                        referenciaIntentoCierre
                                    );

                                if (intentoCierreSnapshot.exists) {
                                    datosIntentoCierre =
                                        intentoCierreSnapshot.data();

                                    if (
                                        datosIntentoCierre.cicloId !== referenciaCicloCaducado.id ||
                                        datosIntentoCierre.estudianteUid !== estudianteUid
                                    ) {
                                        return {
                                            cerrado: false,
                                            identidadInvalida: true
                                        };
                                    }

                                    if (datosIntentoCierre.estado === "en_curso") {
                                        const fechaFinIntento =
                                            convertirFecha(
                                                datosIntentoCierre.fechaHoraFin
                                            );

                                        if (!fechaFinIntento) {
                                            return {
                                                cerrado: false,
                                                fechaInvalida: true
                                            };
                                        }

                                        if (
                                            fechaFinIntento.getTime() >
                                            Date.now()
                                        ) {
                                            return {
                                                cerrado: false,
                                                recuperado: true,
                                                cicloId: referenciaCicloCaducado.id,
                                                numeroCiclo:
                                                    datosCicloActual.numeroCiclo,
                                                estado: datosCicloActual.estado,
                                                totalPreguntas:
                                                    datosCicloActual.totalPreguntas ?? 0
                                            };
                                        }

                                        marcarIntentoCierreVencido = true;
                                    }
                                }
                            }

                            // Todas las lecturas terminaron antes de escribir.
                            if (
                                marcarIntentoCierreVencido &&
                                referenciaIntentoCierre
                            ) {
                                const preparado = await prepararCalificacionIntentoEnTransaccion(
                                    transaccionCierre,
                                    referenciaCicloCaducado,
                                    referenciaIntentoCierre,
                                    datosCicloActual
                                );

                                if (!preparado.correcto) {
                                    return { cerrado: false, calificacionInvalida: true };
                                }

                                transaccionCierre.create(
                                    preparado.referenciaCalificacion,
                                    preparado.documentoCalificacion
                                );

                                transaccionCierre.update(
                                    referenciaIntentoCierre,
                                    {
                                        estado: "vencido",
                                        fechaUltimaActualizacion:
                                            FieldValue.serverTimestamp()
                                    }
                                );
                            }

                            transaccionCierre.update(
                                referenciaCicloCaducado,
                                {
                                    estado: "caducado",
                                    intentoEnCursoId: null,
                                    fechaCaducidadConfirmada:
                                        FieldValue.serverTimestamp(),
                                    fechaUltimaActualizacion:
                                        FieldValue.serverTimestamp()
                                }
                            );

                            transaccionCierre.delete(referenciaIndice);

                            return { cerrado: true };
                        }
                    );

                    if (resultadoCierre.recuperado) {
                        return res.status(200).json({
                            estado: "correcto",
                            creado: false,
                            recuperado: true,
                            cicloId: resultadoCierre.cicloId,
                            numeroCiclo: resultadoCierre.numeroCiclo,
                            estadoCiclo: resultadoCierre.estado,
                            totalPreguntas: resultadoCierre.totalPreguntas
                        });
                    }

                    if (resultadoCierre.identidadInvalida) {
                        return res.status(409).json({
                            error: "El intento asociado no pertenece al ciclo y estudiante esperados."
                        });
                    }

                    if (resultadoCierre.punteroInvalido) {
                        return res.status(409).json({
                            error: "El identificador del intento en curso no es válido."
                        });
                    }
                    if (resultadoCierre.calificacionInvalida) {
                        return res.status(409).json({
                            error: "No se pudo preparar la calificación del intento vencido. El ciclo no fue cerrado."
                        });
                    }

                    if (resultadoCierre.fechaInvalida) {
                        return res.status(409).json({
                            error: "No se pudo determinar la fecha de vencimiento del intento anterior."
                        });
                    }
                } catch (errorCierre) {
                    console.error(
                        "Error al cerrar el ciclo caducado:",
                        errorCierre.message
                    );

                    return res.status(500).json({
                        error: "No se pudo confirmar la caducidad del ciclo."
                    });
                }
            }

            console.error(
                "Error al obtener o crear el ciclo del estudiante:",
                error.message
            );

            return res.status(error.statusCode || 500).json({
                error: error.message ||
                    "No se pudo obtener o crear el ciclo del examen."
            });
        }
    }
);

router.get(
    "/:cicloId/preguntas",
    verificarEstudiante,
    async (req, res) => {
        try {
            const cicloId = req.params.cicloId;
            const estudianteUid = req.usuario.uid;

            if (
                typeof cicloId !== "string" ||
                !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId)
            ) {
                return res.status(400).json({
                    error: "El identificador del ciclo no es válido."
                });
            }

            const referenciaCiclo = coleccionCiclos.doc(cicloId);

            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(
                    referenciaCiclo
                );

                if (!cicloSnapshot.exists) {
                    return {
                        statusCode: 404,
                        error: "No se encontró el ciclo del examen."
                    };
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    return {
                        statusCode: 403,
                        error: "No tienes autorización para consultar este ciclo."
                    };
                }

                if (!(await examenPublicadoEnTransaccion(transaccion, ciclo))) {
                    return {
                        statusCode: 409,
                        error: "El examen ya no está publicado y no está disponible."
                    };
                }

                if (
                    ciclo.estado !== "activo" &&
                    ciclo.estado !== "caducado"
                ) {
                    return {
                        statusCode: 409,
                        error: "El ciclo del examen no está activo."
                    };
                }

                const fechaCaducidad = convertirFecha(
                    ciclo.fechaCaducidad
                );

                if (!fechaCaducidad) {
                    return {
                        statusCode: 409,
                        error: "El ciclo del examen no tiene una fecha de caducidad válida."
                    };
                }

                if (
                    typeof ciclo.intentoEnCursoId !== "string" ||
                    !/^[A-Za-z0-9_-]{1,150}$/.test(
                        ciclo.intentoEnCursoId
                    )
                ) {
                    return {
                        statusCode: 409,
                        error: "No existe un intento en curso para consultar las preguntas."
                    };
                }

                const referenciaIntento = referenciaCiclo
                    .collection("intentos")
                    .doc(ciclo.intentoEnCursoId);

                const intentoSnapshot = await transaccion.get(
                    referenciaIntento
                );

                if (!intentoSnapshot.exists) {
                    return {
                        statusCode: 409,
                        error: "No se encontró el intento en curso."
                    };
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    return {
                        statusCode: 403,
                        error: "El intento no pertenece a este ciclo o estudiante."
                    };
                }

                if (intento.estado !== "en_curso") {
                    if (
                        (
                            intento.estado === "vencido" ||
                            intento.estado === "perdido_conexion" ||
                            intento.estado === "abandonado" ||
                            intento.estado === "salida_pantalla"
                        ) &&
                        ciclo.intentoEnCursoId === referenciaIntento.id
                    ) {
                        transaccion.update(referenciaCiclo, {
                            intentoEnCursoId: null,
                            fechaUltimaActualizacion:
                                FieldValue.serverTimestamp()
                        });
                    }

                    return {
                        statusCode: 409,
                        error: "El intento ya no se encuentra en curso."
                    };
                }

                const referenciaPreguntasIntento = referenciaIntento
                    .collection("preguntas")
                    .orderBy("orden", "asc");

                // Preferir las preguntas propias del intento.
                let preguntasSnapshot = await transaccion.get(
                    referenciaPreguntasIntento
                );

                // Compatibilidad con intentos creados antes de este cambio.
                if (preguntasSnapshot.empty) {
                    const referenciaPreguntasCiclo = referenciaCiclo
                        .collection("preguntas")
                        .orderBy("orden", "asc");

                    preguntasSnapshot = await transaccion.get(
                        referenciaPreguntasCiclo
                    );
                }

                // Todas las lecturas terminan antes de cualquier escritura.

                const ahora = new Date();
                const evaluacion = evaluarEstadoIntento(intento, ahora);

                if (evaluacion.estado === "fecha_invalida") {
                    return {
                        statusCode: 409,
                        error: "No se pudo determinar el estado temporal del intento."
                    };
                }

                const cierre = await cerrarIntentoEnTransaccion(
                    transaccion,
                    referenciaCiclo,
                    referenciaIntento,
                    ciclo,
                    intento,
                    ahora
                );

                if (evaluacion.estado !== "en_curso") {
                    if (!cierre.cerrado) {
                        return {
                            statusCode: 409,
                            error: "El intento ya no puede continuar."
                        };
                    }

                    return {
                        statusCode: 409,
                        error: evaluacion.estado === "vencido"
                            ? "El tiempo del intento ha finalizado."
                            : "Se agotó el plazo de recuperación de conexión."
                    };
                }

                if (!cierre.cerrado && cierre.motivo !== "continua_activo") {
                    return {
                        statusCode: 409,
                        error: "El intento ya no puede continuar."
                    };
                }

                return {
                    statusCode: 200,
                    ciclo,
                    preguntasSnapshot
                };
            });

            if (resultado.statusCode !== 200) {
                return res.status(resultado.statusCode).json({
                    error: resultado.error
                });
            }

            const preguntas = resultado.preguntasSnapshot.docs.map(
                prepararPreguntaEstudiante
            );

            return res.status(200).json({
                estado: "correcto",
                cicloId,
                numeroCiclo: resultado.ciclo.numeroCiclo,
                totalPreguntas: preguntas.length,
                preguntas
            });

        } catch (error) {
            console.error(
                "Error al consultar las preguntas del ciclo:",
                error
            );

            return res.status(500).json({
                error: "No se pudieron consultar las preguntas del examen."
            });
        }
    }
);
router.post(
    "/:cicloId/iniciar-intento",
    verificarEstudiante,
    async (req, res) => {
        const cicloId = req.params.cicloId;
        const estudianteUid = req.usuario.uid;

        if (
            typeof cicloId !== "string" ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId)
        ) {
            return res.status(400).json({
                error: "El identificador del ciclo no es válido."
            });
        }

        const referenciaCiclo = coleccionCiclos.doc(cicloId);
        const referenciaNuevoIntento = referenciaCiclo
            .collection("intentos")
            .doc();

        let referenciaIntentoVencidoPendiente = null;

        try {
            const resultado = await db.runTransaction(async transaccion => {
                referenciaIntentoVencidoPendiente = null;
                // Coordinar el inicio con los cambios de cobertura.
                await transaccion.get(referenciaCoordinacionGlobal);

                const cicloSnapshot = await transaccion.get(referenciaCiclo);

                if (!cicloSnapshot.exists) {
                    const error = new Error(
                        "No se encontró el ciclo del examen."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    const error = new Error(
                        "No tienes autorización para iniciar este ciclo."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                const ahora = new Date();

                // Si existe un intento vigente, se recupera sin consumir
                // otra oportunidad ni volver a exigir cobertura.
                let referenciaIntentoAnterior = null;
                let intentoAnterior = null;
                let estadoAnteriorParaCerrar = null;

                if (
                    ciclo.intentoEnCursoId !== null &&
                    ciclo.intentoEnCursoId !== undefined &&
                    (
                        typeof ciclo.intentoEnCursoId !== "string" ||
                        !/^[A-Za-z0-9_-]{1,150}$/.test(ciclo.intentoEnCursoId)
                    )
                ) {
                    const error = new Error(
                        "El identificador del intento en curso no es válido."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (ciclo.intentoEnCursoId) {
                    referenciaIntentoAnterior = referenciaCiclo
                        .collection("intentos")
                        .doc(ciclo.intentoEnCursoId);

                    const intentoSnapshot = await transaccion.get(
                        referenciaIntentoAnterior
                    );

                    if (intentoSnapshot.exists) {
                        intentoAnterior = intentoSnapshot.data();

                        if (
                            intentoAnterior.cicloId !== cicloId ||
                            intentoAnterior.estudianteUid !== estudianteUid
                        ) {
                            const error = new Error(
                                "El intento asociado no pertenece al ciclo y estudiante esperados."
                            );
                            error.statusCode = 409;
                            throw error;
                        }

                        if (intentoAnterior.estado === "en_curso") {
                            const fechaInicioAnterior = convertirFecha(
                                intentoAnterior.fechaHoraInicio
                            );

                            if (!fechaInicioAnterior) {
                                const error = new Error(
                                    "El intento en curso no tiene una fecha de inicio válida."
                                );
                                error.statusCode = 409;
                                throw error;
                            }

                            const evaluacionAnterior = evaluarEstadoIntento(
                                intentoAnterior,
                                ahora
                            );

                            if (evaluacionAnterior.estado === "fecha_invalida") {
                                const error = new Error(
                                    "El intento en curso no tiene fechas temporales válidas."
                                );
                                error.statusCode = 409;
                                throw error;
                            }

                            if (evaluacionAnterior.estado === "vencido") {
                                estadoAnteriorParaCerrar = "vencido";
                                referenciaIntentoVencidoPendiente =
                                    referenciaIntentoAnterior;
                            }
                    }
                }

                }
                if (ciclo.estado !== "activo") {
                    const error = new Error(
                        "El ciclo del examen no está activo."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const fechaCaducidadCiclo = convertirFecha(
                    ciclo.fechaCaducidad
                );

                if (
                    !fechaCaducidadCiclo ||
                    fechaCaducidadCiclo.getTime() <= ahora.getTime()
                ) {
                    const error = new Error(
                        "El periodo de disponibilidad del examen ha finalizado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                // Recuperar el intento vigente sin consumir otra oportunidad.
                if (
                    intentoAnterior &&
                    intentoAnterior.estado === "en_curso"
                ) {
                    const evaluacionRecuperacion = evaluarEstadoIntento(
                        intentoAnterior,
                        ahora
                    );

                    if (evaluacionRecuperacion.estado === "en_curso") {
                        const fechaInicioRecuperada = convertirFecha(
                            intentoAnterior.fechaHoraInicio
                        );
                        const fechaFinRecuperada = convertirFecha(
                            intentoAnterior.fechaHoraFin
                        );

                        if (!fechaInicioRecuperada || !fechaFinRecuperada) {
                            const error = new Error(
                                "El intento en curso no tiene fechas válidas."
                            );
                            error.statusCode = 409;
                            throw error;
                        }

                        if (
                            !Number.isInteger(ciclo.intentosPermitidos) ||
                            ciclo.intentosPermitidos < 1 ||
                            !Number.isInteger(ciclo.intentosConsumidos) ||
                            ciclo.intentosConsumidos < 0 ||
                            !Number.isInteger(ciclo.duracionMinutos) ||
                            ciclo.duracionMinutos < 1 ||
                            !Number.isInteger(intentoAnterior.numeroIntento) ||
                            intentoAnterior.numeroIntento < 1 ||
                            !Number.isInteger(intentoAnterior.duracionMinutos) ||
                            intentoAnterior.duracionMinutos < 1
                        ) {
                            const error = new Error(
                                "La configuración del intento no es válida."
                            );
                            error.statusCode = 409;
                            throw error;
                        }

                        return {
                            recuperado: true,
                            intentoId: referenciaIntentoAnterior.id,
                            numeroIntento: intentoAnterior.numeroIntento,
                            intentosPermitidos: ciclo.intentosPermitidos,
                            estado: "en_curso",
                            fechaHoraInicio: fechaInicioRecuperada.toISOString(),
                            fechaHoraFin: fechaFinRecuperada.toISOString(),
                            duracionMinutos: intentoAnterior.duracionMinutos
                        };
                    }
                }

                if (
                    !Number.isInteger(ciclo.intentosPermitidos) ||
                    ciclo.intentosPermitidos < 1 ||
                    !Number.isInteger(ciclo.duracionMinutos) ||
                    ciclo.duracionMinutos < 1 ||
                    !Number.isInteger(ciclo.intentosConsumidos) ||
                    ciclo.intentosConsumidos < 0
                ) {
                    const error = new Error(
                        "La configuración de intentos del ciclo no es válida."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (
                    ciclo.intentosConsumidos >= ciclo.intentosPermitidos
                ) {
                    const error = new Error(
                        "Ya consumiste todos los intentos permitidos para este examen."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const referenciaCampo = db
                    .collection("campos_estudio")
                    .doc(ciclo.campoEstudioId);

                const referenciaExamen = referenciaCampo
                    .collection("examenes")
                    .doc(ciclo.examenId);

                const consultaAsignaciones = db
                    .collection("asignaciones_examenes")
                    .where("estado", "==", "activa");

                const consultaMembresias = db
                    .collectionGroup("integrantes")
                    .where("uid", "==", estudianteUid);

                const consultaPreguntasBanco = referenciaExamen
                    .collection("preguntas")
                    .where("estado", "==", "activa");

                const [
                    examenSnapshot,
                    asignacionesSnapshot,
                    membresiasSnapshot,
                    preguntasBancoSnapshot,
                    exclusionesSnapshot
                ] = await Promise.all([
                    transaccion.get(referenciaExamen),
                    transaccion.get(consultaAsignaciones),
                    transaccion.get(consultaMembresias),
                    transaccion.get(consultaPreguntasBanco),
                    transaccion.get(db.collectionGroup("exclusiones").where("uid", "==", estudianteUid))
                ]);

                const idsAsignacionesExcluidas = new Set(
                    exclusionesSnapshot.docs
                        .map(documento => documento.ref.parent.parent)
                        .filter(referencia => referencia !== null)
                        .map(referencia => referencia.id)
                );

                if (
                    !examenSnapshot.exists ||
                    examenSnapshot.data().estado !== "publicado"
                ) {
                    const error = new Error(
                        "El examen no existe o no está publicado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const datosExamen = examenSnapshot.data() || {};
                const configuracion = datosExamen.configuracion || {};
                const cicloActual = ciclo || {};
                const campoId = cicloActual.campoEstudioId;
                const examenIdLimpio = cicloActual.examenId;

                const gruposMembresia = new Set();
                for (const membresia of membresiasSnapshot.docs) {
                    const refGrupo = membresia.ref.parent.parent;
                    if (refGrupo && refGrupo.parent && refGrupo.parent.id === "grupos") {
                        gruposMembresia.add(refGrupo.id);
                    }
                }

                const asignacionConFechas = asignacionesSnapshot.docs
                    .find((documento) => {
                        const asig = documento.data();

                        if (campoId && asig.campoEstudioId !== campoId) {
                            return false;
                        }
                        if (examenIdLimpio && asig.examenId !== examenIdLimpio) {
                            return false;
                        }
                        if (asig.tipoDestinatario === "estudiante") {
                            return asig.destinatarioId === estudianteUid;
                        }
                        if (asig.tipoDestinatario === "grupo") {
                            return (
                                gruposMembresia.has(asig.destinatarioId) &&
                                !idsAsignacionesExcluidas.has(documento.id)
                            );
                        }
                        return false;
                    })
                    ?.data() || {};

                const fechaInicioAsignacion = convertirFecha(
                    asignacionConFechas.fechaHoraInicio
                );
                const fechaInicioConfiguracion = convertirFecha(
                    configuracion.fechaHoraInicio
                );
                const fechaInicio =
                    fechaInicioAsignacion && fechaInicioConfiguracion
                        ? new Date(
                              Math.min(
                                  fechaInicioAsignacion.getTime(),
                                  fechaInicioConfiguracion.getTime()
                              )
                          )
                        : fechaInicioAsignacion || fechaInicioConfiguracion;

                const fechaFinAsignacion = convertirFecha(
                    asignacionConFechas.fechaHoraFin
                );
                const fechaFinConfiguracion = convertirFecha(
                    configuracion.fechaHoraFin
                );
                const fechaFin =
                    fechaFinAsignacion && fechaFinConfiguracion
                        ? new Date(
                              Math.max(
                                  fechaFinAsignacion.getTime(),
                                  fechaFinConfiguracion.getTime()
                              )
                          )
                        : fechaFinConfiguracion || fechaFinAsignacion;

                if (
                    !fechaInicio ||
                    !fechaFin ||
                    fechaFin.getTime() <= fechaInicio.getTime()
                ) {
                    const error = new Error(
                        "El examen no tiene una disponibilidad correctamente configurada."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (ahora.getTime() < fechaInicio.getTime()) {
                    const error = new Error(
                        "El periodo de disponibilidad del examen todavía no ha comenzado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (ahora.getTime() >= fechaFin.getTime()) {
                    const error = new Error(
                        "El periodo de disponibilidad del examen ha finalizado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                // Obtener los grupos a los que pertenece actualmente
                // el estudiante y comprobar cuáles siguen activos.
                const referenciasGrupos = membresiasSnapshot.docs
                    .map(membresia => membresia.ref.parent.parent)
                    .filter(referencia =>
                        referencia &&
                        referencia.parent.id === "grupos"
                    );

                const referenciasUnicas = [
                    ...new Map(
                        referenciasGrupos.map(referencia => [
                            referencia.id,
                            referencia
                        ])
                    ).values()
                ];

                const documentosGrupos = await Promise.all(
                    referenciasUnicas.map(referencia =>
                        transaccion.get(referencia)
                    )
                );

                const gruposActivos = new Set();

                documentosGrupos.forEach(documento => {
                    if (
                        documento.exists &&
                        documento.data().estado === "activo"
                    ) {
                        gruposActivos.add(documento.id);
                    }
                });

                const tieneCobertura = asignacionesSnapshot.docs.some(
                    documento => {
                        const asignacion = documento.data();

                        if (
                            asignacion.campoEstudioId !== ciclo.campoEstudioId ||
                            asignacion.examenId !== ciclo.examenId
                        ) {
                            return false;
                        }

                        if (asignacion.tipoDestinatario === "estudiante") {
                            return asignacion.destinatarioId === estudianteUid;
                        }

                        if (asignacion.tipoDestinatario === "grupo") {
                            return (
                                gruposActivos.has(asignacion.destinatarioId) &&
                                !idsAsignacionesExcluidas.has(documento.id)
                            );
                        }

                        return false;
                    }
                );

                if (!tieneCobertura) {
                    const error = new Error(
                        "Ya no tienes una asignación activa para este examen."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                const preguntasOriginales = new Map(
                    preguntasBancoSnapshot.docs.map(documento => [
                        documento.id,
                        documento
                    ])
                );

                const idsActivos = [...preguntasOriginales.keys()];
                let idsPreguntasIntento;

                try {
                    idsPreguntasIntento = obtenerPreguntasSeleccionadas(
                        configuracion,
                        idsActivos
                    );
                } catch (error) {
                    error.statusCode = 409;
                    throw error;
                }

                const preguntasIntento = idsPreguntasIntento.map(
                    (preguntaId, indice) => {
                        const documentoOriginal =
                            preguntasOriginales.get(preguntaId);

                        const datosPregunta = documentoOriginal.data();
                        const contenidoPregunta = datosPregunta.pregunta || {};

                        const pregunta = {
                            ...contenidoPregunta,
                            ...(Array.isArray(contenidoPregunta.opciones) &&
                                configuracion?.aleatorizarRespuestas === true
                                ? {
                                    opciones: aleatorizarOpciones(contenidoPregunta.opciones)
                                }
                                : {})
                        };

                        return {
                            id: preguntaId,
                            orden: indice + 1,
                            numeroOriginal: datosPregunta.numeroOriginal,
                            tipo: datosPregunta.tipo,
                            pregunta
                        };
                    }
                );
                const escriturasCierreAnterior =
                    estadoAnteriorParaCerrar ? 3 : 0;

                if (
                    preguntasIntento.length +
                    escriturasCierreAnterior +
                    2 > 500
                ) {
                    const error = new Error(
                        "La cantidad de preguntas supera el límite seguro de operaciones de la transacción."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const numeroIntento = ciclo.intentosConsumidos + 1;
                const fechaHoraInicio = ahora;
                const fechaHoraFin = new Date(
                    ahora.getTime() + ciclo.duracionMinutos * 60 * 1000
                );

                // Todas las lecturas de la transacción ya se realizaron.
                if (
                    estadoAnteriorParaCerrar &&
                    referenciaIntentoAnterior &&
                    intentoAnterior
                ) {
                    const resultadoCierreAnterior =
                        await cerrarIntentoEnTransaccion(
                            transaccion,
                            referenciaCiclo,
                            referenciaIntentoAnterior,
                            ciclo,
                            intentoAnterior,
                            ahora
                        );

                    if (!resultadoCierreAnterior.cerrado) {
                        const error = new Error(
                            "No se pudo cerrar correctamente el intento anterior."
                        );
                        error.statusCode = 409;
                        throw error;
                    }
                }

                preguntasIntento.forEach(pregunta => {
                    const referenciaPregunta = referenciaNuevoIntento
                        .collection("preguntas")
                        .doc(pregunta.id);

                    transaccion.create(referenciaPregunta, {
                        preguntaOriginalId: pregunta.id,
                        orden: pregunta.orden,
                        numeroOriginal: pregunta.numeroOriginal,
                        tipo: pregunta.tipo,
                        pregunta: pregunta.pregunta,
                        fechaCopia: FieldValue.serverTimestamp()
                    });
                });

                transaccion.create(referenciaNuevoIntento, {
                    cicloId,
                    estudianteUid,
                    estado: "en_curso",
                    numeroIntento,
                    fechaHoraInicio: Timestamp.fromDate(fechaHoraInicio),
                    ultimoHeartbeat: Timestamp.fromDate(fechaHoraInicio),
                    fechaHoraFin: Timestamp.fromDate(fechaHoraFin),
                    duracionMinutos: ciclo.duracionMinutos,
                    fechaCreacion: FieldValue.serverTimestamp()
                });

                transaccion.update(referenciaCiclo, {
                    intentosConsumidos: FieldValue.increment(1),
                    intentoEnCursoId: referenciaNuevoIntento.id,
                    fechaUltimaActualizacion:
                        FieldValue.serverTimestamp()
                });

                return {
                    recuperado: false,
                    intentoId: referenciaNuevoIntento.id,
                    numeroIntento,
                    intentosPermitidos: ciclo.intentosPermitidos,
                    estado: "en_curso",
                    fechaHoraInicio: fechaHoraInicio.toISOString(),
                    fechaHoraFin: fechaHoraFin.toISOString(),
                    duracionMinutos: ciclo.duracionMinutos
                };
            });

            return res.status(200).json({
                estado: "correcto",
                cicloId,
                ...resultado
            });

        } catch (error) {
            if (referenciaIntentoVencidoPendiente) {
                try {
                    await db.runTransaction(async transaccionVencimiento => {
                        const cicloActualSnapshot =
                            await transaccionVencimiento.get(referenciaCiclo);

                        if (!cicloActualSnapshot.exists) {
                            return;
                        }

                        const cicloActual = cicloActualSnapshot.data();

                        if (
                            cicloActual.estudianteUid !== estudianteUid ||
                            cicloActual.intentoEnCursoId !==
                                referenciaIntentoVencidoPendiente.id
                        ) {
                            return;
                        }

                        const intentoActualSnapshot =
                            await transaccionVencimiento.get(
                                referenciaIntentoVencidoPendiente
                            );

                        if (!intentoActualSnapshot.exists) {
                            return;
                        }

                        const intentoActual = intentoActualSnapshot.data();
                        if (
                            intentoActual.cicloId !== cicloId ||
                            intentoActual.estudianteUid !== estudianteUid
                        ) {
                            return;
                        }

                        await cerrarIntentoEnTransaccion(
                            transaccionVencimiento,
                            referenciaCiclo,
                            referenciaIntentoVencidoPendiente,
                            cicloActual,
                            intentoActual,
                            new Date()
                        );
                    });
                } catch (errorVencimiento) {
                    console.error(
                        "No se pudo registrar el vencimiento del intento:",
                        errorVencimiento
                    );
                }
            }

            console.error(
                "Error al iniciar el intento del examen:",
                error
            );

            return res.status(error.statusCode || 500).json({
                error: error.statusCode
                    ? error.message
                    : "No se pudo iniciar el intento del examen."
            });
        }
    }
);
router.get(
    "/:cicloId/intentos/:intentoId/respuestas",
    verificarEstudiante,
    async (req, res) => {
        try {
            const { cicloId, intentoId } = req.params;
            const estudianteUid = req.usuario.uid;

            if (
                !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
                !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
            ) {
                return res.status(400).json({
                    error: "Los identificadores no son válidos."
                });
            }

            const referenciaCiclo = coleccionCiclos.doc(cicloId);
            const referenciaIntento = referenciaCiclo
                .collection("intentos").doc(intentoId);

            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(referenciaCiclo);

                if (!cicloSnapshot.exists) {
                    return { statusCode: 404, error: "No se encontró el ciclo." };
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    return { statusCode: 403, error: "No tienes autorización para consultar este ciclo." };
                }

                if (!(await examenPublicadoEnTransaccion(transaccion, ciclo))) {
                    return {
                        statusCode: 409,
                        error: "El examen ya no está publicado y no está disponible."
                    };
                }

                const intentoSnapshot = await transaccion.get(referenciaIntento);

                if (!intentoSnapshot.exists) {
                    return { statusCode: 404, error: "No se encontró el intento." };
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    return { statusCode: 403, error: "El intento no pertenece a este estudiante." };
                }

                const respuestasSnapshot = await transaccion.get(
                    referenciaIntento.collection("respuestas")
                );

                return { statusCode: 200, respuestasSnapshot };
            });

            if (resultado.statusCode !== 200) {
                return res.status(resultado.statusCode).json({
                    error: resultado.error
                });
            }

            const respuestas = resultado.respuestasSnapshot.docs.map(documento => {
                const datos = documento.data();

                return {
                    preguntaId: documento.id,
                    respuesta: datos.respuesta,
                    revisionCliente: datos.revisionCliente,
                    version: datos.version,
                    fechaHoraActualizacion: fechaRespuestaParaCliente(
                        datos.fechaHoraActualizacion
                    )
                };
            });

            return res.status(200).json({
                estado: "correcto",
                cicloId,
                intentoId,
                totalRespuestas: respuestas.length,
                respuestas
            });

        } catch (error) {
            console.error("Error al consultar respuestas:", error);
            return res.status(500).json({
                error: "No se pudieron consultar las respuestas."
            });
        }
    }
);

router.post(
    "/:cicloId/intentos/:intentoId/heartbeat",
    verificarEstudiante,
    async (req, res) => {
        const { cicloId, intentoId } = req.params;
        const estudianteUid = req.usuario.uid;

        if (
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
        ) {
            return res.status(400).json({
                error: "Los identificadores no son válidos."
            });
        }

        const referenciaCiclo = coleccionCiclos.doc(cicloId);
        const referenciaIntento = referenciaCiclo
            .collection("intentos")
            .doc(intentoId);

        try {
            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(referenciaCiclo);

                if (!cicloSnapshot.exists) {
                    return {
                        statusCode: 404,
                        error: "No se encontró el ciclo."
                    };
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    return {
                        statusCode: 403,
                        error: "El ciclo no pertenece a este estudiante."
                    };
                }

                if (!(await examenPublicadoEnTransaccion(transaccion, ciclo))) {
                    return {
                        statusCode: 409,
                        error: "El examen ya no está publicado y no está disponible."
                    };
                }

                const intentoSnapshot = await transaccion.get(
                    referenciaIntento
                );

                if (!intentoSnapshot.exists) {
                    return {
                        statusCode: 404,
                        error: "No se encontró el intento."
                    };
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    return {
                        statusCode: 403,
                        error: "El intento no pertenece a este estudiante."
                    };
                }

                if (intento.estado !== "en_curso") {
                    if (ciclo.intentoEnCursoId === intentoId) {
                        transaccion.update(referenciaCiclo, {
                            intentoEnCursoId: null,
                            fechaUltimaActualizacion:
                                FieldValue.serverTimestamp()
                        });
                    }

                    return {
                        statusCode: 409,
                        error: "El intento ya no está en curso.",
                        estado: intento.estado
                    };
                }

                if (ciclo.intentoEnCursoId !== intentoId) {
                    return {
                        statusCode: 409,
                        error: "El intento ya no es el activo del ciclo."
                    };
                }

                const ahora = new Date();
                const evaluacion = evaluarEstadoIntento(intento, ahora);

                if (evaluacion.estado === "fecha_invalida") {
                    return {
                        statusCode: 409,
                        error: evaluacion.motivo
                    };
                }

                if (evaluacion.estado !== "en_curso") {
                    const cierre = await cerrarIntentoEnTransaccion(
                        transaccion,
                        referenciaCiclo,
                        referenciaIntento,
                        ciclo,
                        intento,
                        ahora
                    );

                    if (!cierre.cerrado) {
                        return {
                            statusCode: 409,
                            error: "No se pudo cerrar el intento."
                        };
                    }

                    return {
                        statusCode: 409,
                        error: cierre.motivo,
                        estado: cierre.estado
                    };
                }

                transaccion.update(referenciaIntento, {
                    ultimoHeartbeat: Timestamp.fromDate(ahora),
                    fechaUltimaActualizacion:
                        FieldValue.serverTimestamp()
                });

                return {
                    statusCode: 200,
                    estado: "en_curso",
                    cicloId,
                    intentoId,
                    ultimoHeartbeat: ahora.toISOString()
                };
            });

            return res.status(resultado.statusCode).json(resultado);

        } catch (error) {
            console.error("Error al renovar heartbeat:", error);
            return res.status(500).json({
                error: "No se pudo renovar la conexión del intento."
            });
        }
    }
);

router.post(
    "/:cicloId/intentos/:intentoId/entregar",
    verificarEstudiante,
    async (req, res) => {
        const { cicloId, intentoId } = req.params;
        const estudianteUid = req.usuario.uid;

        if (
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
        ) {
            return res.status(400).json({
                error: "Los identificadores no son válidos."
            });
        }

        const referenciaCiclo = coleccionCiclos.doc(cicloId);
        const referenciaIntento = referenciaCiclo
            .collection("intentos")
            .doc(intentoId);

        try {
            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(
                    referenciaCiclo
                );

                if (!cicloSnapshot.exists) {
                    return {
                        statusCode: 404,
                        error: "No se encontró el ciclo."
                    };
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    return {
                        statusCode: 403,
                        error: "El ciclo no pertenece a este estudiante."
                    };
                }

                if (!(await examenPublicadoEnTransaccion(transaccion, ciclo))) {
                    return {
                        statusCode: 409,
                        error: "El examen ya no está publicado y no está disponible."
                    };
                }

                const intentoSnapshot = await transaccion.get(
                    referenciaIntento
                );

                if (!intentoSnapshot.exists) {
                    return {
                        statusCode: 404,
                        error: "No se encontró el intento."
                    };
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    return {
                        statusCode: 403,
                        error: "El intento no pertenece a este estudiante."
                    };
                }

                // Entrega previamente confirmada: respuesta idempotente.
                if (intento.estado === "entregado") {
                    if (ciclo.intentoEnCursoId === intentoId) {
                        transaccion.update(referenciaCiclo, {
                            intentoEnCursoId: null,
                            fechaUltimaActualizacion:
                                FieldValue.serverTimestamp()
                        });
                    }

                    const fechaEntrega = convertirFecha(
                        intento.fechaHoraEntrega
                    );

                    return {
                        statusCode: 200,
                        estado: "entregado",
                        cicloId,
                        intentoId,
                        fechaHoraEntrega: fechaEntrega
                            ? fechaEntrega.toISOString()
                            : null,
                        entregaPreviamenteConfirmada: true
                    };
                }

                if (intento.estado !== "en_curso") {
                    return {
                        statusCode: 409,
                        error: "El intento ya está cerrado.",
                        estado: intento.estado
                    };
                }

                if (ciclo.intentoEnCursoId !== intentoId) {
                    return {
                        statusCode: 409,
                        error: "El intento ya no es el activo del ciclo."
                    };
                }

                const ahora = new Date();
                const evaluacion = evaluarEstadoIntento(
                    intento,
                    ahora
                );

                if (evaluacion.estado === "fecha_invalida") {
                    return {
                        statusCode: 409,
                        error: evaluacion.motivo
                    };
                }

                if (evaluacion.estado !== "en_curso") {
                    const cierre = await cerrarIntentoEnTransaccion(
                        transaccion,
                        referenciaCiclo,
                        referenciaIntento,
                        ciclo,
                        intento,
                        ahora
                    );

                    return {
                        statusCode: 409,
                        error: cierre.cerrado
                            ? evaluacion.motivo
                            : "No se pudo cerrar el intento.",
                        estado: cierre.cerrado
                            ? cierre.estado
                            : undefined
                    };
                }

                // Preparar y guardar la calificación antes de confirmar la entrega.
                const preparado = await prepararCalificacionIntentoEnTransaccion(
                    transaccion,
                    referenciaCiclo,
                    referenciaIntento,
                    ciclo
                );

                if (!preparado.correcto) {
                    return {
                        statusCode: 409,
                        error: "No se pudo preparar la calificación. La entrega no fue confirmada."
                    };
                }

                transaccion.create(
                    preparado.referenciaCalificacion,
                    preparado.documentoCalificacion
                );

                // Cierre definitivo y liberación del ciclo atómicos.
                transaccion.update(referenciaIntento, {
                    estado: "entregado",
                    fechaHoraEntrega: Timestamp.fromDate(ahora),
                    fechaUltimaActualizacion:
                        FieldValue.serverTimestamp()
                });

                transaccion.update(referenciaCiclo, {
                    intentoEnCursoId: null,
                    fechaUltimaActualizacion:
                        FieldValue.serverTimestamp()
                });

                return {
                    statusCode: 200,
                    estado: "entregado",
                    cicloId,
                    intentoId,
                    fechaHoraEntrega: ahora.toISOString(),
                    entregaPreviamenteConfirmada: false
                };
            });

            return res.status(resultado.statusCode).json(resultado);

        } catch (error) {
            console.error("Error al entregar el intento:", error);
            return res.status(500).json({
                error: "No se pudo confirmar la entrega del examen."
            });
        }
    }
);

router.put(
    "/:cicloId/intentos/:intentoId/respuestas",
    verificarEstudiante,
    async (req, res) => {
        try {
            const { cicloId, intentoId } = req.params;
            const estudianteUid = req.usuario.uid;
            const operaciones = req.body?.operaciones;

            if (
                !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId) ||
                !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
            ) {
                return res.status(400).json({
                    error: "Los identificadores no son válidos."
                });
            }

            if (
                !Array.isArray(operaciones) ||
                operaciones.length < 1 ||
                operaciones.length > 50
            ) {
                return res.status(400).json({
                    error: "El lote debe contener entre 1 y 50 operaciones."
                });
            }

            const idsPreguntas = new Set();
            const idsOperaciones = new Set();

            for (const operacion of operaciones) {
                if (
                    !operacion ||
                    typeof operacion !== "object" ||
                    Array.isArray(operacion) ||
                    typeof operacion.preguntaId !== "string" ||
                    !/^[A-Za-z0-9_-]{1,150}$/.test(operacion.preguntaId)
                ) {
                    return res.status(400).json({
                        error: "Una operación contiene un identificador de pregunta inválido."
                    });
                }

                if (
                    !Number.isSafeInteger(operacion.revisionCliente) ||
                    operacion.revisionCliente < 1
                ) {
                    return res.status(400).json({
                        error: "La revisión de cliente debe ser un entero positivo seguro."
                    });
                }

                if (
                    typeof operacion.operacionId !== "string" ||
                    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                        operacion.operacionId
                    )
                ) {
                    return res.status(400).json({
                        error: "El identificador de operación debe ser un UUID versión 4."
                    });
                }

                if (
                    !Object.prototype.hasOwnProperty.call(operacion, "respuesta") ||
                    operacion.respuesta === null
                ) {
                    return res.status(400).json({
                        error: "La operación debe incluir una respuesta no nula."
                    });
                }

                if (
                    idsPreguntas.has(operacion.preguntaId) ||
                    idsOperaciones.has(operacion.operacionId)
                ) {
                    return res.status(400).json({
                        error: "No se permiten preguntas u operaciones duplicadas en el lote."
                    });
                }

                idsPreguntas.add(operacion.preguntaId);
                idsOperaciones.add(operacion.operacionId);
            }

            const referenciaCiclo = coleccionCiclos.doc(cicloId);
            const referenciaIntento = referenciaCiclo
                .collection("intentos").doc(intentoId);

            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(referenciaCiclo);

                if (!cicloSnapshot.exists) {
                    return { statusCode: 404, error: "No se encontró el ciclo." };
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    return { statusCode: 403, error: "No tienes autorización para modificar este ciclo." };
                }

                if (!(await examenPublicadoEnTransaccion(transaccion, ciclo))) {
                    return {
                        statusCode: 409,
                        error: "El examen ya no está publicado y no está disponible."
                    };
                }

                const intentoSnapshot = await transaccion.get(referenciaIntento);

                if (!intentoSnapshot.exists) {
                    return { statusCode: 404, error: "No se encontró el intento." };
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    return { statusCode: 403, error: "El intento no pertenece a este estudiante." };
                }

                if (intento.estado !== "en_curso") {
                    return { statusCode: 409, error: "El intento ya no está en curso." };
                }

                if (ciclo.intentoEnCursoId !== intentoId) {
                    return { statusCode: 409, error: "El intento ya no es el activo del ciclo." };
                }

                const consultaPreguntasIntento = await transaccion.get(
                    referenciaIntento.collection("preguntas").limit(1)
                );

                const referenciaColeccionPreguntas =
                    consultaPreguntasIntento.empty
                        ? referenciaCiclo.collection("preguntas")
                        : referenciaIntento.collection("preguntas");

                const referencias = operaciones.map(operacion => ({
                    operacion,
                    pregunta: referenciaColeccionPreguntas.doc(
                        operacion.preguntaId
                    ),
                    respuesta: referenciaIntento.collection("respuestas").doc(
                        operacion.preguntaId
                    )
                }));

                const documentos = [];

                // Primero se realizan todas las lecturas.
                for (const referencia of referencias) {
                    const preguntaSnapshot = await transaccion.get(referencia.pregunta);
                    const respuestaSnapshot = await transaccion.get(referencia.respuesta);

                    documentos.push({
                        ...referencia,
                        preguntaSnapshot,
                        respuestaSnapshot
                    });
                }

                // Todas las lecturas del lote ya finalizaron.
                const ahora = new Date();
                const evaluacion = evaluarEstadoIntento(intento, ahora);

                if (evaluacion.estado === "fecha_invalida") {
                    return {
                        statusCode: 409,
                        error: "No se pudo determinar el estado temporal del intento."
                    };
                }

                // La ventana técnica permite recibir respuestas pendientes hasta 15 segundos
                // después del vencimiento; el frontend bloquea nuevas ediciones al expirar.
                const fechaFin = convertirFecha(intento.fechaHoraFin);
                const dentroGraciaSincronizacion =
                    evaluacion.estado === "vencido" &&
                    fechaFin &&
                    ahora.getTime() <= fechaFin.getTime() + 15 * 1000;

                if (evaluacion.estado !== "en_curso" && !dentroGraciaSincronizacion) {
                    const cierre = await cerrarIntentoEnTransaccion(
                        transaccion,
                        referenciaCiclo,
                        referenciaIntento,
                        ciclo,
                        intento,
                        ahora
                    );

                    if (!cierre.cerrado) {
                        return {
                            statusCode: 409,
                            error: "El intento ya no puede continuar."
                        };
                    }

                    return {
                        statusCode: 409,
                        error: evaluacion.estado === "vencido"
                            ? "Finalizó el plazo de sincronización posterior al vencimiento."
                            : "Se agotó el plazo de recuperación de conexión."
                    };
                }
                // Validación estructural y de versiones.
                for (const documento of documentos) {
                    if (!documento.preguntaSnapshot.exists) {
                        return {
                            statusCode: 400,
                            error: "Una pregunta no pertenece a este examen."
                        };
                    }

                    const datosPregunta = documento.preguntaSnapshot.data();

                    const errorValidacion = validarRespuestaEstructural(
                        datosPregunta.tipo,
                        datosPregunta.pregunta || {},
                        documento.operacion.respuesta
                    );

                    if (errorValidacion) {
                        return {
                            statusCode: 400,
                            error: errorValidacion,
                            preguntaId: documento.operacion.preguntaId
                        };
                    }

                    if (documento.respuestaSnapshot.exists) {
                        const anterior = documento.respuestaSnapshot.data();
                        const nueva = documento.operacion;

                        if (
                            !Number.isSafeInteger(anterior.revisionCliente) ||
                            anterior.revisionCliente < 1 ||
                            !Number.isSafeInteger(anterior.version) ||
                            anterior.version < 1
                        ) {
                            return {
                                statusCode: 409,
                                error: "El registro anterior tiene un control de versiones inválido."
                            };
                        }

                        if (
                            nueva.revisionCliente === anterior.revisionCliente &&
                            nueva.operacionId !== anterior.ultimaOperacionId
                        ) {
                            return {
                                statusCode: 409,
                                error: "Existe un conflicto entre operaciones con la misma revisión.",
                                preguntaId: nueva.preguntaId
                            };
                        }

                        const normalizarRespuesta = valor => {
                            if (Array.isArray(valor)) {
                                return valor.map(normalizarRespuesta);
                            }

                            if (valor && typeof valor === "object") {
                                return Object.fromEntries(
                                    Object.keys(valor).sort().map(clave => [
                                        clave,
                                        normalizarRespuesta(valor[clave])
                                    ])
                                );
                            }

                            return valor;
                        };

                        if (
                            nueva.operacionId === anterior.ultimaOperacionId &&
                            (
                                nueva.revisionCliente !== anterior.revisionCliente ||
                                JSON.stringify(normalizarRespuesta(nueva.respuesta)) !==
                                JSON.stringify(normalizarRespuesta(anterior.respuesta))
                            )
                        ) {
                            return {
                                statusCode: 409,
                                error: "El identificador de operación ya fue utilizado con otra revisión o contenido.",
                                preguntaId: nueva.preguntaId
                            };
                        }
                    }
                }

                // Después de completar todas las lecturas, se escribe.
                const resultadosOperaciones = [];

                for (const documento of documentos) {
                    const operacion = documento.operacion;
                    const existe = documento.respuestaSnapshot.exists;
                    const anterior = existe
                        ? documento.respuestaSnapshot.data()
                        : null;

                    if (
                        existe &&
                        anterior.ultimaOperacionId === operacion.operacionId
                    ) {
                        resultadosOperaciones.push({
                            preguntaId: operacion.preguntaId,
                            estado: "confirmada",
                            revisionCliente: operacion.revisionCliente,
                            version: anterior.version
                        });
                        continue;
                    }

                    if (
                        existe &&
                        operacion.revisionCliente < anterior.revisionCliente
                    ) {
                        resultadosOperaciones.push({
                            preguntaId: operacion.preguntaId,
                            estado: "obsoleta",
                            revisionCliente: operacion.revisionCliente,
                            version: anterior.version
                        });
                        continue;
                    }

                    const nuevaVersion = existe ? anterior.version + 1 : 1;

                    transaccion.set(documento.respuesta, {
                        preguntaId: operacion.preguntaId,
                        respuesta: operacion.respuesta,
                        fechaHoraActualizacion: FieldValue.serverTimestamp(),
                        version: nuevaVersion,
                        revisionCliente: operacion.revisionCliente,
                        ultimaOperacionId: operacion.operacionId
                    });

                    resultadosOperaciones.push({
                        preguntaId: operacion.preguntaId,
                        estado: "sincronizada",
                        revisionCliente: operacion.revisionCliente,
                        version: nuevaVersion
                    });
                }

                return {
                    statusCode: 200,
                    resultadosOperaciones
                };
            });

            if (resultado.statusCode !== 200) {
                return res.status(resultado.statusCode).json({
                    error: resultado.error,
                    ...(resultado.preguntaId
                        ? { preguntaId: resultado.preguntaId }
                        : {})
                });
            }

            return res.status(200).json({
                estado: "correcto",
                cicloId,
                intentoId,
                totalOperaciones: resultado.resultadosOperaciones.length,
                resultados: resultado.resultadosOperaciones
            });

        } catch (error) {
            console.error("Error al sincronizar respuestas:", error);
            return res.status(500).json({
                error: "No se pudieron sincronizar las respuestas."
            });
        }
    }
);

router.post(
    "/:cicloId/vencer-intento",
    verificarEstudiante,
    async (req, res) => {
        const cicloId = req.params.cicloId;
        const estudianteUid = req.usuario.uid;
        const intentoId = req.body?.intentoId;

        if (
            typeof cicloId !== "string" ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId)
        ) {
            return res.status(400).json({
                error: "El identificador del ciclo no es válido."
            });
        }

        if (
            typeof intentoId !== "string" ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
        ) {
            return res.status(400).json({
                error: "El identificador del intento no es válido."
            });
        }

        const referenciaCiclo = coleccionCiclos.doc(cicloId);
        const referenciaIntento = referenciaCiclo
            .collection("intentos")
            .doc(intentoId);

        try {
            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(referenciaCiclo);

                if (!cicloSnapshot.exists) {
                    const error = new Error(
                        "No se encontró el ciclo del examen."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    const error = new Error(
                        "No tienes autorización para vencer este intento."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                const intentoSnapshot = await transaccion.get(
                    referenciaIntento
                );

                if (!intentoSnapshot.exists) {
                    const error = new Error(
                        "No se encontró el intento del examen."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    const error = new Error(
                        "El intento no pertenece a este ciclo o estudiante."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                // Los cierres terminales son idempotentes.
                // Nunca se cambia un intento de un estado terminal a otro.
                if (
                    intento.estado === "vencido" ||
                    intento.estado === "perdido_conexion" ||
                    intento.estado === "abandonado" ||
                    intento.estado === "salida_pantalla"
                ) {
                    if (ciclo.intentoEnCursoId === intentoId) {
                        transaccion.update(referenciaCiclo, {
                            intentoEnCursoId: null,
                            fechaUltimaActualizacion:
                                FieldValue.serverTimestamp()
                        });
                    }

                    return {
                        estado: intento.estado,
                        cicloId,
                        intentoId,
                        yaRegistrado: true
                    };
                }

                if (intento.estado !== "en_curso") {
                    const error = new Error(
                        "El intento ya no se encuentra en curso."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (ciclo.intentoEnCursoId !== intentoId) {
                    const error = new Error(
                        "El intento ya no es el intento activo del ciclo."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const ahora = new Date();
                const evaluacion = evaluarEstadoIntento(intento, ahora);

                if (evaluacion.estado === "fecha_invalida") {
                    const error = new Error(
                        "No se pudo determinar el estado temporal del intento."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (evaluacion.estado === "en_curso") {
                    const error = new Error(
                        "El tiempo del intento o el plazo de recuperación todavía no ha finalizado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const cierre = await cerrarIntentoEnTransaccion(
                    transaccion,
                    referenciaCiclo,
                    referenciaIntento,
                    ciclo,
                    intento,
                    ahora
                );

                if (!cierre.cerrado) {
                    const error = new Error(
                        "No se pudo cerrar el intento en el estado esperado."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                return {
                    estado: cierre.estado,
                    cicloId,
                    intentoId,
                    yaRegistrado: false
                };
            });

            return res.status(200).json(resultado);
        } catch (error) {
            console.error(
                "Error al registrar el vencimiento del intento:",
                error
            );

            return res.status(error.statusCode || 500).json({
                error: error.statusCode
                    ? error.message
                    : "No se pudo registrar el vencimiento del intento."
            });
        }
    }
);

function datosCicloCaducado(ciclo, ahora) {
    const fechaCaducidad = convertirFecha(ciclo.fechaCaducidad);

    return (
        ciclo.estado === "activo" &&
        fechaCaducidad &&
        fechaCaducidad.getTime() <= ahora.getTime()
    );
}

router.post(
    "/:cicloId/perder-intento",
    verificarEstudiante,
    async (req, res) => {
        const cicloId = req.params.cicloId;
        const estudianteUid = req.usuario.uid;
        const intentoId = req.body?.intentoId;
        const estadoSolicitado = req.body?.estado;

        if (
            typeof cicloId !== "string" ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(cicloId)
        ) {
            return res.status(400).json({
                error: "El identificador del ciclo no es válido."
            });
        }

        if (
            typeof intentoId !== "string" ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(intentoId)
        ) {
            return res.status(400).json({
                error: "El identificador del intento no es válido."
            });
        }

        const motivosCierre = {
            abandonado: "abandono_voluntario",
            salida_pantalla: "salida_explicita"
        };

        if (!Object.prototype.hasOwnProperty.call(
            motivosCierre,
            estadoSolicitado
        )) {
            return res.status(400).json({
                error: "El estado de cierre solicitado no es válido."
            });
        }

        const referenciaCiclo = coleccionCiclos.doc(cicloId);
        const referenciaIntento = referenciaCiclo
            .collection("intentos")
            .doc(intentoId);

        try {
            const resultado = await db.runTransaction(async transaccion => {
                const cicloSnapshot = await transaccion.get(referenciaCiclo);

                if (!cicloSnapshot.exists) {
                    const error = new Error(
                        "No se encontró el ciclo del examen."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const ciclo = cicloSnapshot.data();

                if (ciclo.estudianteUid !== estudianteUid) {
                    const error = new Error(
                        "No tienes autorización sobre este ciclo."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                const intentoSnapshot = await transaccion.get(
                    referenciaIntento
                );

                if (!intentoSnapshot.exists) {
                    const error = new Error(
                        "No se encontró el intento del examen."
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const intento = intentoSnapshot.data();

                if (
                    intento.cicloId !== cicloId ||
                    intento.estudianteUid !== estudianteUid
                ) {
                    const error = new Error(
                        "El intento no pertenece a este ciclo o estudiante."
                    );
                    error.statusCode = 403;
                    throw error;
                }

                if (intento.estado !== "en_curso") {
                    if (ciclo.intentoEnCursoId === intentoId) {
                        transaccion.update(referenciaCiclo, {
                            intentoEnCursoId: null,
                            fechaUltimaActualizacion:
                                FieldValue.serverTimestamp()
                        });
                    }

                    return {
                        estado: intento.estado,
                        cicloId,
                        intentoId,
                        yaRegistrado: true
                    };
                }

                const preparado =
                    await prepararCalificacionIntentoEnTransaccion(
                        transaccion,
                        referenciaCiclo,
                        referenciaIntento,
                        ciclo
                    );

                if (!preparado.correcto) {
                    const error = new Error(
                        preparado.error ||
                            "No se pudo registrar el cierre del intento."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                transaccion.create(
                    preparado.referenciaCalificacion,
                    prepararCalificacionIntentoPerdido(preparado)
                );

                transaccion.update(referenciaIntento, {
                    estado: estadoSolicitado,
                    motivoCierre: motivosCierre[estadoSolicitado],
                    fechaUltimaActualizacion: FieldValue.serverTimestamp()
                });

                transaccion.update(referenciaCiclo, {
                    intentoEnCursoId: null,
                    fechaUltimaActualizacion: FieldValue.serverTimestamp()
                });

                return {
                    estado: estadoSolicitado,
                    cicloId,
                    intentoId,
                    yaRegistrado: false
                };
            });

            return res.status(200).json(resultado);
        } catch (error) {
            console.error("Error al cerrar voluntariamente el intento:", error);
            const status = error.statusCode || 500;
            return res.status(status).json({
                error:
                    error.message ||
                    "No se pudo cerrar el intento."
            });
        }
    }
);

module.exports = router;
