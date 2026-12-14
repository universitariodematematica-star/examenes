const express = require("express");
const crypto = require("crypto");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");

function convertirFecha(valor) {
    if (!valor) return null;
    if (typeof valor.toDate === "function") {
        const d = valor.toDate();
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = valor instanceof Date ? valor : new Date(valor);
    return Number.isNaN(d.getTime()) ? null : d;
}

function esDisponibilidadVigente(datosAsignacion, ahoraMs) {
    const fechaFin = convertirFecha(datosAsignacion?.fechaHoraFin);
    if (!fechaFin) return true;
    return fechaFin.getTime() > ahoraMs;
}

const router = express.Router();
const db = getFirestore(app);

// Documento común para coordinar todas las operaciones
// que puedan modificar la cobertura de estudiantes.
const referenciaCoordinacionGlobal = db
    .collection("coordinacion_asignaciones_examenes")
    .doc("global");

// POST: previsualizar cobertura de integrantes antes de asignar.
router.post("/previsualizar", verificarDocente, async (req, res) => {
    try {
        const {
            campoEstudioId,
            examenId,
            destinatarios
        } = req.body || {};

        if (
            typeof campoEstudioId !== "string" ||
            !campoEstudioId.trim() ||
            typeof examenId !== "string" ||
            !examenId.trim()
        ) {
            return res.status(400).json({
                error: "Debes proporcionar el campo de estudio y el examen."
            });
        }

        if (
            !Array.isArray(destinatarios) ||
            destinatarios.length === 0 ||
            destinatarios.length > 100 ||
            !destinatarios.every((d) =>
                d &&
                d.tipoDestinatario === "grupo" &&
                typeof d.destinatarioId === "string" &&
                d.destinatarioId.trim()
            )
        ) {
            return res.status(400).json({
                error: "Debes proporcionar entre 1 y 100 grupos válidos."
            });
        }

        const campoId = campoEstudioId.trim();
        const examenIdLimpio = examenId.trim();
        const gruposUnicos = [
            ...new Set(destinatarios.map((d) => d.destinatarioId.trim()))
        ];

        const ahoraMs = Date.now();

        const coordinacion = await referenciaCoordinacionGlobal.get();
        const bloqueoPreparacion =
            coordinacion.exists
                ? coordinacion.data().bloqueoPreparacion
                : null;

        const venceEn = convertirFecha(
            bloqueoPreparacion?.venceEn
        );

        if (venceEn && venceEn.getTime() > ahoraMs) {
            return res.status(423).json({
                error: "Hay otra operación de asignación en preparación. Inténtalo nuevamente cuando finalice."
            });
        }

        const referenciaCampo = db
            .collection("campos_estudio")
            .doc(campoId);

        const referenciaExamen = referenciaCampo
            .collection("examenes")
            .doc(examenIdLimpio);

        const [documentoCampo, documentoExamen] = await Promise.all([
            referenciaCampo.get(),
            referenciaExamen.get()
        ]);

        if (!documentoCampo.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        if (!documentoExamen.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe."
            });
        }

        const datosExamen = documentoExamen.data();

        if (datosExamen.estado !== "publicado") {
            return res.status(409).json({
                error: "Solo se pueden asignar exámenes publicados."
            });
        }

        const configuracion = datosExamen.configuracion || {};

        const asignacionesSnapshot = await db
            .collection("asignaciones_examenes")
            .where("examenId", "==", examenIdLimpio)
            .get();

        const asignacionesActivas = asignacionesSnapshot.docs
            .filter((documento) => {
                const datos = documento.data();

                if (
                    datos.campoEstudioId !== campoId ||
                    datos.estado !== "activa"
                ) {
                    return false;
                }

                const fechaInicio = convertirFecha(
                    datos.fechaHoraInicio ?? configuracion.fechaHoraInicio
                );

                const fechaFin = convertirFecha(
                    datos.fechaHoraFin ?? configuracion.fechaHoraFin
                );

                return Boolean(
                    fechaInicio &&
                    fechaFin &&
                    fechaFin.getTime() > fechaInicio.getTime() &&
                    fechaFin.getTime() >= ahoraMs
                );
            });

        const asignacionesIndividuales = new Map();
        const asignacionesGrupales = [];

        for (const documento of asignacionesActivas) {
            const datos = documento.data();

            if (
                datos.tipoDestinatario === "estudiante" &&
                datos.destinatarioId
            ) {
                if (!asignacionesIndividuales.has(datos.destinatarioId)) {
                    asignacionesIndividuales.set(datos.destinatarioId, []);
                }

                asignacionesIndividuales.get(datos.destinatarioId).push({
                    asignacionId: documento.id,
                    tipo: "individual",
                    nombre: datos.nombreDestinatario || "Asignación individual"
                });
            }

            if (
                datos.tipoDestinatario === "grupo" &&
                datos.destinatarioId
            ) {
                asignacionesGrupales.push({
                    asignacionId: documento.id,
                    grupoId: datos.destinatarioId,
                    nombre: datos.nombreDestinatario || datos.destinatarioId
                });
            }
        }

        const gruposNecesarios = new Set([
            ...gruposUnicos,
            ...asignacionesGrupales.map((a) => a.grupoId)
        ]);

        const datosGrupos = await Promise.all(
            Array.from(gruposNecesarios).map(async (grupoId) => {
                const referenciaGrupo = db
                    .collection("grupos")
                    .doc(grupoId);

                const documentoGrupo = await referenciaGrupo.get();

                if (
                    !documentoGrupo.exists ||
                    documentoGrupo.data().estado !== "activo"
                ) {
                    return {
                        grupoId,
                        activo: false,
                        integrantes: new Set()
                    };
                }

                const integrantesSnapshot = await referenciaGrupo
                    .collection("integrantes")
                    .get();

                return {
                    grupoId,
                    activo: true,
                    nombre: documentoGrupo.data().nombre || "",
                    integrantes: new Set(
                        integrantesSnapshot.docs.map((d) => d.id)
                    )
                };
            })
        );

        const gruposPorId = new Map(
            datosGrupos.map((grupo) => [grupo.grupoId, grupo])
        );

        const exclusionesPorAsignacion = await Promise.all(
            asignacionesGrupales.map(async (asignacion) => {
                const snapshot = await db
                    .collection("asignaciones_examenes")
                    .doc(asignacion.asignacionId)
                    .collection("exclusiones")
                    .get();

                return [
                    asignacion.asignacionId,
                    new Set(snapshot.docs.map((d) => d.id))
                ];
            })
        );

        const exclusiones = new Map(exclusionesPorAsignacion);

        const resultadosGrupos = await Promise.all(
            gruposUnicos.map(async (grupoId) => {
                const grupo = gruposPorId.get(grupoId);

                if (!grupo || !grupo.activo) {
                    return {
                        grupoId,
                        estado: "no_valido",
                        motivo: "El grupo no existe o no está activo.",
                        integrantes: []
                    };
                }

                const integrantes = await Promise.all(
                    Array.from(grupo.integrantes).map(async (uid) => {
                        const usuario = await db
                            .collection("usuarios")
                            .doc(uid)
                            .get();

                        if (!usuario.exists) {
                            return {
                                uid,
                                nombre: "Usuario no encontrado",
                                estadoUsuario: "no_valido",
                                yaCubierto: false,
                                seleccionable: false,
                                origenCobertura: []
                            };
                        }

                        const datosUsuario = usuario.data();

                        const estadoUsuario =
                            datosUsuario.rol === "estudiante" &&
                            datosUsuario.estado === "activo"
                                ? "activo"
                                : "no_valido";

                        const origenCobertura = [];

                        if (estadoUsuario === "activo") {
                            for (
                                const asignacion of
                                (asignacionesIndividuales.get(uid) || [])
                            ) {
                                origenCobertura.push(asignacion);
                            }

                            for (const asignacion of asignacionesGrupales) {
                                const grupoAnterior = gruposPorId.get(
                                    asignacion.grupoId
                                );

                                if (
                                    grupoAnterior &&
                                    grupoAnterior.activo &&
                                    grupoAnterior.integrantes.has(uid) &&
                                    !exclusiones
                                        .get(asignacion.asignacionId)
                                        ?.has(uid)
                                ) {
                                    origenCobertura.push({
                                        asignacionId: asignacion.asignacionId,
                                        tipo: "grupo",
                                        nombre: asignacion.nombre
                                    });
                                }
                            }
                        }

                        const yaCubierto = origenCobertura.length > 0;

                        return {
                            uid,
                            nombre: [
                                datosUsuario.nombre || "",
                                datosUsuario.apellido || ""
                            ].join(" ").trim(),
                            estadoUsuario,
                            yaCubierto,
                            seleccionable:
                                estadoUsuario === "activo" && !yaCubierto,
                            origenCobertura
                        };
                    })
                );

                return {
                    grupoId,
                    nombre: grupo.nombre,
                    estado: "valido",
                    integrantes
                };
            })
        );

        return res.status(200).json({
            mensaje: "Previsualización de cobertura completada.",
            grupos: resultadosGrupos
        });

    } catch (error) {
        console.error(
            "Error al previsualizar asignaciones:",
            error.message
        );

        return res.status(500).json({
            error: "No se pudo consultar la cobertura de los grupos."
        });
    }
});
// POST: crear asignaciones para uno o varios destinatarios.
router.post("/", verificarDocente, async (req, res) => {
    try {
        const {
            campoEstudioId,
            examenId,
            destinatarios,
            fechaHoraInicio,
            fechaHoraFin,
            intentosPermitidos,
            exclusionesPorGrupo = {}
        } = req.body || {};

        if (!Number.isInteger(intentosPermitidos) || intentosPermitidos < 1) {
            return res.status(400).json({
                error: "El límite de intentos debe ser un entero mayor o igual que 1."
            });
        }

        if (
            typeof fechaHoraInicio !== "string" ||
            typeof fechaHoraFin !== "string"
        ) {
            return res.status(400).json({
                error: "Debes proporcionar las fechas de apertura y cierre."
            });
        }

        const fechaInicio = new Date(fechaHoraInicio);
        const fechaFin = new Date(fechaHoraFin);

        if (
            Number.isNaN(fechaInicio.getTime()) ||
            Number.isNaN(fechaFin.getTime()) ||
            fechaFin <= fechaInicio
        ) {
            return res.status(400).json({
                error: "El periodo de presentación no es válido."
            });
        }

        if (
            typeof campoEstudioId !== "string" ||
            !campoEstudioId.trim() ||
            typeof examenId !== "string" ||
            !examenId.trim()
        ) {
            return res.status(400).json({
                error: "Debes proporcionar el campo de estudio y el examen."
            });
        }

        if (
            !Array.isArray(destinatarios) ||
            destinatarios.length === 0 ||
            destinatarios.length > 100
        ) {
            return res.status(400).json({
                error: "Debes proporcionar entre 1 y 100 destinatarios."
            });
        }

        const destinatariosValidos = destinatarios.every((destinatario) =>
            destinatario &&
            ["grupo", "estudiante"].includes(destinatario.tipoDestinatario) &&
            typeof destinatario.destinatarioId === "string" &&
            destinatario.destinatarioId.trim()
        );

        if (!destinatariosValidos) {
            return res.status(400).json({
                error: "La lista contiene destinatarios no válidos."
            });
        }

        if (             !exclusionesPorGrupo ||             typeof exclusionesPorGrupo !== "object" ||             Array.isArray(exclusionesPorGrupo) ||             Object.values(exclusionesPorGrupo).some((uids) =>                 !Array.isArray(uids) ||                 !uids.every((uid) => typeof uid === "string" && uid.trim())             )         ) {             return res.status(400).json({                 error: "Las exclusiones de integrantes no tienen un formato válido."             });         }

        const campoId = campoEstudioId.trim();
        const examenIdLimpio = examenId.trim();

        const destinatariosUnicos = [
            ...new Map(
                destinatarios.map((destinatario) => {
                    const tipo = destinatario.tipoDestinatario;
                    const id = destinatario.destinatarioId.trim();

                    return [`${tipo}:${id}`, {
                        tipoDestinatario: tipo,
                        destinatarioId: id
                    }];
                })
            ).values()
        ];

        const referenciaCampo = db.collection("campos_estudio").doc(campoId);
        const documentoCampo = await referenciaCampo.get();

        if (!documentoCampo.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const referenciaExamen = referenciaCampo
            .collection("examenes")
            .doc(examenIdLimpio);

        const documentoExamen = await referenciaExamen.get();

        if (!documentoExamen.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe."
            });
        }

        if (documentoExamen.data().estado !== "publicado") {
            return res.status(409).json({
                error: "Solo se pueden asignar exámenes publicados."
            });
        }

        const nombreCampoEstudio = documentoCampo.data().nombre || "";
        const nombreExamen = documentoExamen.data().nombre || "";

        // Los grupos se procesan primero para evitar duplicidades lógicas
        // cuando una solicitud incluye grupos y estudiantes individuales.
        const destinatariosOrdenados = [
            ...destinatariosUnicos.filter((d) => d.tipoDestinatario === "grupo"),
            ...destinatariosUnicos.filter((d) => d.tipoDestinatario === "estudiante")
        ];

        const resultados = [];

        for (const destinatario of destinatariosOrdenados) {
            try {
                const { tipoDestinatario, destinatarioId } = destinatario;

                let nombreDestinatario = "";
                let referenciaGrupo = null;

                if (tipoDestinatario === "grupo") {
                    referenciaGrupo = db.collection("grupos").doc(destinatarioId);
                    const grupo = await referenciaGrupo.get();

                    if (!grupo.exists || grupo.data().estado !== "activo") {
                        resultados.push({
                            ...destinatario,
                            estado: "no_valido",
                            motivo: "El grupo no existe o no está activo."
                        });
                        continue;
                    }

                    nombreDestinatario = grupo.data().nombre || "";
                } else {
                    const estudiante = await db.collection("usuarios")
                        .doc(destinatarioId)
                        .get();

                    if (
                        !estudiante.exists ||
                        estudiante.data().rol !== "estudiante" ||
                        estudiante.data().estado !== "activo"
                    ) {
                        resultados.push({
                            ...destinatario,
                            estado: "no_valido",
                            motivo: "El estudiante no existe o no está activo."
                        });
                        continue;
                    }


                    const integrantesSnapshot = await db
                        .collectionGroup("integrantes")
                        .get();

                    const datos = estudiante.data();
                    nombreDestinatario =
                        `${datos.nombre || ""} ${datos.apellido || ""}`.trim();
                }

                const referenciaAsignaciones =
                    db.collection("asignaciones_examenes");

                const claveBloqueo = crypto
                    .createHash("sha256")
                    .update(JSON.stringify([
                        campoId,
                        examenIdLimpio,
                        tipoDestinatario,
                        destinatarioId
                    ]))
                    .digest("hex");

                const referenciaBloqueo = db
                    .collection("asignaciones_examenes_activas")
                    .doc(claveBloqueo);

                // Todas las asignaciones comparten el mismo documento
                // de coordinación para proteger también los cambios
                // concurrentes en las pertenencias a grupos.

                const resultado = await db.runTransaction(async (transaccion) => {
                    const bloqueo = await transaccion.get(referenciaBloqueo);
                    await transaccion.get(referenciaCoordinacionGlobal);

                    const consultaActivas = referenciaAsignaciones
                        .where("examenId", "==", examenIdLimpio);

                    const asignaciones = await transaccion.get(consultaActivas);

                    if (bloqueo.exists) {
                        return {
                            estado: "ya_asignada",
                            motivo: "Este destinatario ya tiene una asignación activa."
                        };
                    }

                    const asignacionesActivas = asignaciones.docs.filter((documento) => {
                        const datos = documento.data();

                        return (
                            datos.campoEstudioId === campoId &&
                            datos.estado === "activa"
                        );
                    });

                    const duplicado = asignacionesActivas.some((documento) => {
                        const datos = documento.data();

                        return (
                            datos.tipoDestinatario === tipoDestinatario &&
                            datos.destinatarioId === destinatarioId
                        );
                    });

                    if (duplicado) {
                        return {
                            estado: "ya_asignada",
                            motivo: "Este destinatario ya tiene una asignación activa."
                        };
                    }

                    let integrantesGrupo = null;

                    if (tipoDestinatario === "estudiante") {
                        // Comprobar si el estudiante ya está cubierto
                        // por alguna asignación activa a uno de sus grupos.
                        const gruposAsignados = asignacionesActivas.filter(
                            (documento) =>
                                documento.data().tipoDestinatario === "grupo"
                        );

                        for (const documentoGrupo of gruposAsignados) {
                            const grupoId = documentoGrupo.data().destinatarioId;

                            const referenciaIntegrante = db
                                .collection("grupos")
                                .doc(grupoId)
                                .collection("integrantes")
                                .doc(destinatarioId);

                            const integrante = await transaccion.get(
                                referenciaIntegrante
                            );

                            if (integrante.exists) {
                                return {
                                    estado: "ya_asignada",
                                    motivo: "Este estudiante ya recibe el examen mediante el grupo: " +
                                        (documentoGrupo.data().nombreDestinatario || grupoId) + "."
                                };
                            }
                        }
                    } else {
                        // Comprobar si algún integrante del grupo ya tiene
                        // una asignación individual activa del mismo examen.
                        const referenciaIntegrantes = referenciaGrupo
                            .collection("integrantes");

                        integrantesGrupo = await transaccion.get(
                            referenciaIntegrantes
                        );

                        for (const documentoIntegrante of integrantesGrupo.docs) {
                            const asignacionIndividual = asignacionesActivas.find(
                                (documento) => {
                                    const datos = documento.data();

                                    return (
                                        datos.tipoDestinatario === "estudiante" &&
                                        datos.destinatarioId === documentoIntegrante.id
                                    );
                                }
                            );

                            if (asignacionIndividual) {
                                return {
                                    estado: "ya_asignada",
                                    motivo: "El estudiante " +
                                        (asignacionIndividual.data().nombreDestinatario ||
                                            documentoIntegrante.id) +
                                        " ya tiene una asignación individual activa."
                                };
                            }
                        }
                    }

                    const exclusionesGrupo = tipoDestinatario === "grupo"
                        ? [...new Set(exclusionesPorGrupo[destinatarioId] || [])]
                        : [];

                    if (exclusionesGrupo.length > 0) {
                        const integrantesIds = new Set(
                            (integrantesGrupo?.docs || []).map((documento) => documento.id)
                        );

                        const exclusionesValidas = exclusionesGrupo.every((uid) =>
                            integrantesIds.has(uid)
                        );

                        if (!exclusionesValidas) {
                            return {
                                estado: "no_valido",
                                motivo: "Una exclusión no corresponde a un integrante del grupo."
                            };
                        }
                    }

                    // La escritura compartida obliga a serializar las operaciones
                    // concurrentes que intenten asignar este mismo examen.
                    transaccion.set(referenciaCoordinacionGlobal, {
                        ultimaActualizacion: FieldValue.serverTimestamp()
                    }, { merge: true });

                    const nuevaAsignacion = referenciaAsignaciones.doc();

                    transaccion.create(nuevaAsignacion, {
                        campoEstudioId: campoId,
                        examenId: examenIdLimpio,
                        nombreCampoEstudio,
                        nombreExamen,
                        nombreDestinatario,
                        tipoDestinatario,
                        destinatarioId,
                        estado: "activa",
                        asignadoPor: req.usuario.uid,
                        fechaAsignacion: FieldValue.serverTimestamp(),
                        fechaHoraInicio: Timestamp.fromDate(fechaInicio),
                        fechaHoraFin: Timestamp.fromDate(fechaFin),
                        intentosPermitidos
                    });

                    for (const uid of exclusionesGrupo) {
                        transaccion.create(
                            nuevaAsignacion.collection("exclusiones").doc(uid),
                            {
                                uid,
                                fechaRegistro: FieldValue.serverTimestamp()
                            }
                        );
                    }

                    transaccion.create(referenciaBloqueo, {
                        asignacionId: nuevaAsignacion.id,
                        campoEstudioId: campoId,
                        examenId: examenIdLimpio,
                        tipoDestinatario,
                        destinatarioId,
                        fechaRegistro: FieldValue.serverTimestamp()
                    });

                    return {
                        estado: "asignada",
                        asignacionId: nuevaAsignacion.id
                    };
                });

                resultados.push({
                    ...destinatario,
                    nombreDestinatario,
                    ...resultado
                });

            } catch (error) {
                console.error(
                    "Error al procesar destinatario:",
                    destinatario.destinatarioId,
                    error.message
                );

                resultados.push({
                    ...destinatario,
                    estado: "error",
                    motivo: "No se pudo procesar este destinatario."
                });
            }
        }
        const asignadas = resultados.filter(
            (resultado) => resultado.estado === "asignada"
        ).length;

        const yaAsignadas = resultados.filter(
            (resultado) => resultado.estado === "ya_asignada"
        ).length;

        const noValidas = resultados.filter(
            (resultado) => resultado.estado === "no_valido"
        ).length;

        const errores = resultados.filter(
            (resultado) => resultado.estado === "error"
        ).length;

        return res.status(200).json({
            mensaje: "Proceso de asignación finalizado.",
            resumen: {
                asignadas,
                yaAsignadas,
                noValidas,
                errores
            },
            resultados
        });

    } catch (error) {
        console.error("Error al crear asignaciones:", error.message);

        return res.status(500).json({
            error: "No se pudieron procesar las asignaciones."
        });
    }
});

router.patch("/:asignacionId/revocar", verificarDocente, async (req, res) => {
    try {
        const asignacionId = req.params.asignacionId;

        if (
            typeof asignacionId !== "string" ||
            !asignacionId.trim()
        ) {
            return res.status(400).json({
                error: "El identificador de la asignación no es válido."
            });
        }

        const referenciaAsignacion = db
            .collection("asignaciones_examenes")
            .doc(asignacionId.trim());

        const asignacionSnapPrevio = await referenciaAsignacion.get();
        const datosPrevios = asignacionSnapPrevio.exists ? asignacionSnapPrevio.data() : null;

        const ciclosConsultaSnap = datosPrevios && datosPrevios.campoEstudioId
            ? await db
                .collection("ciclos_examen_estudiantes")
                .where("campoEstudioId", "==", datosPrevios.campoEstudioId)
                .where("examenId", "==", datosPrevios.examenId)
                .where("estado", "==", "activo")
                .get()
            : null;

        const resultado = await db.runTransaction(async (transaccion) => {
            const documento = await transaccion.get(referenciaAsignacion);

            if (!documento.exists) {
                return {
                    estado: "no_encontrada"
                };
            }

            const datos = documento.data();

            if (datos.estado !== "activa") {
                return {
                    estado: "no_activa"
                };
            }

            let uidsAfectados = new Set();
            if (datos.tipoDestinatario === "estudiante" && datos.destinatarioId) {
                uidsAfectados.add(datos.destinatarioId);
            } else if (datos.tipoDestinatario === "grupo" && datos.destinatarioId) {
                const integrantesSnap = await transaccion.get(
                    db.collection("grupos").doc(datos.destinatarioId).collection("integrantes")
                );
                integrantesSnap.docs.forEach(d => {
                    const uid = d.data()?.uid || d.id;
                    if (uid) uidsAfectados.add(uid);
                });
            }

            const candidatosDocs = ciclosConsultaSnap
                ? ciclosConsultaSnap.docs.filter(docCiclo => {
                    const c = docCiclo.data();
                    return (
                        c.campoEstudioId === datos.campoEstudioId &&
                        c.examenId === datos.examenId &&
                        c.estado === "activo" &&
                        (uidsAfectados.size === 0 || uidsAfectados.has(c.estudianteUid))
                    );
                })
                : [];

            // Todas las lecturas en transacción antes de escribir
            const coordinacionSnap = await transaccion.get(referenciaCoordinacionGlobal);
            const bloqueoPreparacion = coordinacionSnap.data()?.bloqueoPreparacion;

            if (bloqueoPreparacion) {
                const venceEn = convertirFecha(bloqueoPreparacion.venceEn);

                if (!venceEn || venceEn.getTime() > Date.now()) {
                    return {
                        estado: "bloqueada_por_preparacion"
                    };
                }
            }

            const claveBloqueo = crypto
                .createHash("sha256")
                .update(JSON.stringify([
                    datos.campoEstudioId,
                    datos.examenId,
                    datos.tipoDestinatario,
                    datos.destinatarioId
                ]))
                .digest("hex");

            const referenciaBloqueo = db
                .collection("asignaciones_examenes_activas")
                .doc(claveBloqueo);

            const bloqueo = await transaccion.get(referenciaBloqueo);

            const snapshotsCiclos = await Promise.all(
                candidatosDocs.map(docCiclo => transaccion.get(docCiclo.ref))
            );

            // Escrituras de la transacción
            transaccion.set(referenciaCoordinacionGlobal, {
                ultimaActualizacion: FieldValue.serverTimestamp()
            }, { merge: true });

            transaccion.update(referenciaAsignacion, {
                estado: "revocada",
                fechaRevocacion: FieldValue.serverTimestamp(),
                revocadaPor: req.usuario.uid
            });

            snapshotsCiclos.forEach(snap => {
                if (!snap.exists) return;
                const d = snap.data();
                if (d.estado === "activo") {
                    transaccion.update(snap.ref, {
                        estado: "revocado",
                        intentosConsumidos: 0,
                        intentoEnCursoId: null,
                        fechaUltimaActualizacion: FieldValue.serverTimestamp()
                    });
                }
            });

            if (
                bloqueo.exists &&
                bloqueo.data().asignacionId === asignacionId.trim()
            ) {
                transaccion.delete(referenciaBloqueo);
            }

            return {
                estado: "revocada"
            };
        });

        if (resultado.estado === "bloqueada_por_preparacion") {
            return res.status(423).json({
                error: "Hay una asignación en preparación. Intenta revocar nuevamente cuando termine."
            });
        }

        if (resultado.estado === "no_encontrada") {
            return res.status(404).json({
                error: "No se encontró la asignación solicitada."
            });
        }

        if (resultado.estado === "no_activa") {
            return res.status(409).json({
                error: "La asignación no está activa o ya fue revocada."
            });
        }

        return res.status(200).json({
            mensaje: "La asignación fue revocada correctamente.",
            asignacionId: asignacionId.trim(),
            estado: "revocada"
        });

    } catch (error) {
        console.error(
            "Error al revocar asignación:",
            error.message
        );

        return res.status(500).json({
            error: "No se pudo revocar la asignación."
        });
    }
});

// GET: consultar el historial de asignaciones con filtros y paginación.
router.get("/", verificarDocente, async (req, res) => {
    try {
        const {
            campoEstudioId,
            examenId,
            estado,
            tipoDestinatario,
            destinatarioId,
            limite,
            cursor
        } = req.query || {};

        const esTextoValido = (valor) =>
            typeof valor === "string" && valor.trim().length > 0;

        if (
            campoEstudioId !== undefined &&
            !esTextoValido(campoEstudioId)
        ) {
            return res.status(400).json({
                error: "El campo de estudio no es válido."
            });
        }

        if (
            examenId !== undefined &&
            !esTextoValido(examenId)
        ) {
            return res.status(400).json({
                error: "El identificador del examen no es válido."
            });
        }

        if (
            estado !== undefined &&
            !["activa", "revocada"].includes(estado)
        ) {
            return res.status(400).json({
                error: "El estado debe ser activa o revocada."
            });
        }

        if (
            tipoDestinatario !== undefined &&
            !["grupo", "estudiante"].includes(tipoDestinatario)
        ) {
            return res.status(400).json({
                error: "El tipo de destinatario no es válido."
            });
        }

        if (
            (tipoDestinatario === undefined) !==
            (destinatarioId === undefined)
        ) {
            return res.status(400).json({
                error: "Debes proporcionar el tipo y el identificador del destinatario."
            });
        }

        if (
            destinatarioId !== undefined &&
            !esTextoValido(destinatarioId)
        ) {
            return res.status(400).json({
                error: "El identificador del destinatario no es válido."
            });
        }

        let cantidad = 20;

        if (limite !== undefined) {
            if (
                typeof limite !== "string" ||
                !/^\d+$/.test(limite)
            ) {
                return res.status(400).json({
                    error: "El límite de registros no es válido."
                });
            }

            cantidad = Number(limite);

            if (!Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 100) {
                return res.status(400).json({
                    error: "El límite debe estar entre 1 y 100."
                });
            }
        }

        let datosCursor = null;

        if (cursor !== undefined) {
            try {
                if (
                    typeof cursor !== "string" ||
                    cursor.length > 2048
                ) {
                    throw new Error("Cursor no válido.");
                }

                datosCursor = JSON.parse(
                    Buffer.from(cursor, "base64url").toString("utf8")
                );

                if (
                    !Number.isSafeInteger(datosCursor.segundos) ||
                    !Number.isInteger(datosCursor.nanosegundos) ||
                    datosCursor.nanosegundos < 0 ||
                    datosCursor.nanosegundos > 999999999 ||
                    typeof datosCursor.id !== "string" ||
                    !datosCursor.id.trim()
                ) {
                    throw new Error("Datos del cursor no válidos.");
                }
            } catch {
                return res.status(400).json({
                    error: "El cursor de paginación no es válido."
                });
            }
        }

        let consulta = db.collection("asignaciones_examenes");

        if (campoEstudioId !== undefined) {
            consulta = consulta.where(
                "campoEstudioId",
                "==",
                campoEstudioId.trim()
            );
        }

        if (examenId !== undefined) {
            consulta = consulta.where(
                "examenId",
                "==",
                examenId.trim()
            );
        }

        if (estado !== undefined) {
            consulta = consulta.where("estado", "==", estado);
        }

        if (tipoDestinatario !== undefined) {
            consulta = consulta
                .where("tipoDestinatario", "==", tipoDestinatario)
                .where("destinatarioId", "==", destinatarioId.trim());
        }

        // El total se calcula en Firestore, sin descargar los documentos.
        const resultadoConteo = await consulta.count().get();
        const total = resultadoConteo.data().count;

        const { FieldPath, Timestamp } = require("firebase-admin/firestore");

        let consultaPagina = consulta
            .orderBy("fechaAsignacion", "desc")
            .orderBy(FieldPath.documentId(), "desc");

        if (datosCursor) {
            const fechaCursor = new Timestamp(
                datosCursor.segundos,
                datosCursor.nanosegundos
            );

            consultaPagina = consultaPagina.startAfter(
                fechaCursor,
                datosCursor.id
            );
        }

        const documentos = await consultaPagina
            .limit(cantidad + 1)
            .get();

        const hayMas = documentos.docs.length > cantidad;

        const documentosPagina = documentos.docs.slice(0, cantidad);

        let siguienteCursor = null;

        if (hayMas && documentosPagina.length > 0) {
            const ultimoDocumento =
                documentosPagina[documentosPagina.length - 1];

            const fecha = ultimoDocumento.data().fechaAsignacion;

            if (!fecha || typeof fecha.seconds !== "number") {
                throw new Error(
                    "No se pudo generar el cursor: una asignación no tiene una fecha válida."
                );
            }

            siguienteCursor = Buffer.from(
                JSON.stringify({
                    segundos: fecha.seconds,
                    nanosegundos: fecha.nanoseconds,
                    id: ultimoDocumento.id
                })
            ).toString("base64url");
        }

        const asignaciones = documentosPagina.map((documento) => ({
            id: documento.id,
            ...documento.data()
        }));

        const cache = new Map();

        const obtenerDocumento = async (clave, referencia) => {
            if (!cache.has(clave)) {
                cache.set(clave, referencia.get());
            }

            return cache.get(clave);
        };

        const resultados = await Promise.all(
            asignaciones.map(async (asignacion) => {
                const {
                    campoEstudioId,
                    examenId,
                    tipoDestinatario,
                    destinatarioId
                } = asignacion;

                let nombreCampoEstudio =
                    asignacion.nombreCampoEstudio || "";

                let nombreExamen =
                    asignacion.nombreExamen || "";

                let nombreDestinatario =
                    asignacion.nombreDestinatario || "";

                if (!nombreCampoEstudio && campoEstudioId) {
                    const documento = await obtenerDocumento(
                        `campo:${campoEstudioId}`,
                        db.collection("campos_estudio").doc(campoEstudioId)
                    );

                    if (documento.exists) {
                        nombreCampoEstudio =
                            documento.data().nombre || "";
                    }
                }

                if (!nombreExamen && campoEstudioId && examenId) {
                    const referenciaExamen = db
                        .collection("campos_estudio")
                        .doc(campoEstudioId)
                        .collection("examenes")
                        .doc(examenId);

                    const documento = await obtenerDocumento(
                        `examen:${campoEstudioId}:${examenId}`,
                        referenciaExamen
                    );

                    if (documento.exists) {
                        nombreExamen =
                            documento.data().nombre || "";
                    }
                }

                if (!nombreDestinatario && destinatarioId) {
                    let referenciaDestinatario;

                    if (tipoDestinatario === "grupo") {
                        referenciaDestinatario = db
                            .collection("grupos")
                            .doc(destinatarioId);
                    } else if (tipoDestinatario === "estudiante") {
                        referenciaDestinatario = db
                            .collection("usuarios")
                            .doc(destinatarioId);
                    }

                    if (referenciaDestinatario) {
                        const documento = await obtenerDocumento(
                            `destinatario:${tipoDestinatario}:${destinatarioId}`,
                            referenciaDestinatario
                        );

                        if (documento.exists) {
                            const datos = documento.data();

                            nombreDestinatario =
                                tipoDestinatario === "grupo"
                                    ? datos.nombre || ""
                                    : `${datos.nombre || ""} ${datos.apellido || ""}`.trim();
                        }
                    }
                }

                const convertirFecha = (fecha) => {
                    if (!fecha) return null;

                    if (typeof fecha.toDate === "function") {
                        return fecha.toDate().toISOString();
                    }

                    if (fecha instanceof Date) {
                        return fecha.toISOString();
                    }

                    return null;
                };

                return {
                    id: asignacion.id,
                    campoEstudioId,
                    nombreCampoEstudio:
                        nombreCampoEstudio || "Campo no disponible",
                    examenId,
                    nombreExamen:
                        nombreExamen || "Examen no disponible",
                    tipoDestinatario,
                    destinatarioId,
                    nombreDestinatario:
                        nombreDestinatario || "Destinatario no disponible",
                    estado: asignacion.estado,
                    asignadoPor: asignacion.asignadoPor || null,
                    fechaAsignacion: convertirFecha(
                        asignacion.fechaAsignacion
                    ),
                    fechaRevocacion: convertirFecha(
                        asignacion.fechaRevocacion
                    ),
                    revocadaPor: asignacion.revocadaPor || null
                };
            })
        );

        return res.status(200).json({
            total,
            limite: cantidad,
            hayMas,
            siguienteCursor,
            asignaciones: resultados
        });

    } catch (error) {
        console.error(
            "Error al consultar historial de asignaciones:",
            error.message
        );

        return res.status(500).json({
            error: "No se pudo consultar el historial de asignaciones."
        });
    }
});
module.exports = router;
