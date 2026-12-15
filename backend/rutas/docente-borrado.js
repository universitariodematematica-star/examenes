"use strict";

const express = require("express");
const crypto = require("crypto");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");

const router = express.Router();
const db = getFirestore(app);
const auth = getAuth(app);

function texto(valor) {
    return typeof valor === "string" ? valor.trim() : "";
}

function validarId(valor) {
    return /^[A-Za-z0-9_-]{1,150}$/.test(valor);
}

async function obtenerCiclos(estudianteUid, campoEstudioId, examenId) {
    let consulta = db.collection("ciclos_examen_estudiantes")
        .where("estudianteUid", "==", estudianteUid);

    if (campoEstudioId) {
        consulta = consulta.where("campoEstudioId", "==", campoEstudioId);
    }

    if (examenId) {
        consulta = consulta.where("examenId", "==", examenId);
    }

    const snapshot = await consulta.get();
    return snapshot.docs;
}

function convertirFechaParaOpciones(valor) {
    let fecha = null;

    if (valor && typeof valor.toDate === "function") {
        fecha = valor.toDate();
    } else if (valor instanceof Date) {
        fecha = valor;
    } else if (typeof valor === "string" || typeof valor === "number") {
        fecha = new Date(valor);
    }

    return fecha instanceof Date && Number.isFinite(fecha.getTime())
        ? fecha
        : null;
}

router.get("/intentos-opciones", verificarDocente, async (req, res) => {
    try {
        const estudianteUid = texto(req.query.estudianteUid);
        const campoEstudioId = texto(req.query.campoEstudioId);
        const examenId = texto(req.query.examenId);

        if (!estudianteUid || !validarId(estudianteUid)) {
            return res.status(400).json({
                error: "El identificador del alumno no es válido."
            });
        }

        if (
            (campoEstudioId && !validarId(campoEstudioId)) ||
            (examenId && !validarId(examenId))
        ) {
            return res.status(400).json({
                error: "Uno de los identificadores enviados no es válido."
            });
        }

        if (examenId && !campoEstudioId) {
            return res.status(400).json({
                error: "Debes seleccionar un campo de estudio."
            });
        }

        const ciclos = await obtenerCiclos(
            estudianteUid,
            campoEstudioId,
            examenId
        );

        // NIVEL 1: CAMPOS DEL ALUMNO
        if (!campoEstudioId) {
            const ids = [...new Set(
                ciclos.map(doc => doc.data().campoEstudioId).filter(Boolean)
            )];

            const campos = await Promise.all(ids.map(async id => {
                const doc = await db.collection("campos_estudio").doc(id).get();

                return doc.exists
                    ? { id, nombre: doc.data().nombre || id }
                    : null;
            }));

            return res.json({
                campos: campos.filter(Boolean).sort((a, b) =>
                    a.nombre.localeCompare(b.nombre, "es")
                )
            });
        }

        // NIVEL 2: EXÁMENES DEL ALUMNO EN EL CAMPO
        if (!examenId) {
            const ids = [...new Set(
                ciclos.map(doc => doc.data().examenId).filter(Boolean)
            )];

            const examenes = await Promise.all(ids.map(async id => {
                const doc = await db.collection("campos_estudio")
                    .doc(campoEstudioId)
                    .collection("examenes")
                    .doc(id)
                    .get();

                return doc.exists
                    ? { id, nombre: doc.data().nombre || id }
                    : null;
            }));

            return res.json({
                examenes: examenes.filter(Boolean).sort((a, b) =>
                    a.nombre.localeCompare(b.nombre, "es")
                )
            });
        }

        // NIVEL 3: INTENTOS DE TODOS LOS CICLOS COINCIDENTES
        const intentos = [];

        for (const cicloDoc of ciclos) {
            const datosCiclo = cicloDoc.data();

            if (datosCiclo.estado === "revocado") {
                continue;
            }

            const snapshotIntentos = await cicloDoc.ref
                .collection("intentos")
                .get();

            for (const intentoDoc of snapshotIntentos.docs) {
                const datos = intentoDoc.data();

                if (
                    datos.cicloId !== cicloDoc.id ||
                    datos.estudianteUid !== estudianteUid
                ) {
                    continue;
                }

                const numero = Number(datos.numeroIntento);

                const fechaCaducidad = convertirFechaParaOpciones(
                    datosCiclo.fechaCaducidad
                );
                const cicloRevocado = datosCiclo.estado === "revocado";
                const cicloVencido =
                    fechaCaducidad !== null &&
                    fechaCaducidad.getTime() <= Date.now();
                const intentoEnCurso =
                    datos.estado === "en_curso" ||
                    datosCiclo.intentoEnCursoId === intentoDoc.id;
                const eliminable =
                    cicloRevocado ||
                    (
                        !intentoEnCurso &&
                        (
                            cicloVencido ||
                            datos.estado === "perdido_conexion"
                        )
                    );

                let motivoNoEliminable = "";
                if (!eliminable && intentoEnCurso) {
                    motivoNoEliminable = "Intento en curso";
                } else if (!eliminable && !cicloRevocado && !cicloVencido) {
                    motivoNoEliminable = fechaCaducidad
                        ? "Ciclo vigente"
                        : "Fecha de caducidad inválida";
                }

                intentos.push({
                    id: intentoDoc.id,
                    cicloId: cicloDoc.id,
                    numeroIntento: Number.isFinite(numero) ? numero : null,
                    estadoIntento: datos.estado || "sin estado",
                    estadoCiclo: datosCiclo.estado || "sin estado",
                    eliminable,
                    motivoNoEliminable,
                    etiqueta:
                        "Intento " +
                        (Number.isFinite(numero) ? numero : "?") +
                        " — " +
                        (datos.estado || "sin estado") +
                        " — Ciclo " +
                        (datosCiclo.numeroCiclo ?? cicloDoc.id)
                });
            }
        }

        intentos.sort((a, b) => {
            const numeroA = a.numeroIntento ?? 0;
            const numeroB = b.numeroIntento ?? 0;

            if (numeroA !== numeroB) return numeroA - numeroB;
            return a.cicloId.localeCompare(b.cicloId);
        });

        return res.json({ intentos });

    } catch (error) {
        console.error("Error al consultar opciones de borrado de intentos:", error);

        return res.status(500).json({
            error: "No se pudieron cargar las opciones de intentos."
        });
    }
});


// BORRADO DEFINITIVO DE UN ALUMNO Y SUS DATOS EXCLUSIVOS.
router.delete("/alumno/:uid", verificarDocente, async (req, res) => {
    const estudianteUid = texto(req.params.uid);

    if (!estudianteUid || !validarId(estudianteUid)) {
        return res.status(400).json({
            error: "El identificador del alumno no es válido."
        });
    }

    try {
        const referenciaUsuario = db.collection("usuarios").doc(estudianteUid);
        const usuarioSnap = await referenciaUsuario.get();

        if (!usuarioSnap.exists || usuarioSnap.data().rol !== "estudiante") {
            return res.status(404).json({
                error: "No existe un alumno con ese identificador."
            });
        }

        // No comenzar si hay una preparación de asignaciones vigente.
        const referenciaCoordinacion = db
            .collection("coordinacion_asignaciones_examenes")
            .doc("global");

        const coordinacionSnap = await referenciaCoordinacion.get();
        const bloqueoPreparacion = coordinacionSnap.exists
            ? coordinacionSnap.data().bloqueoPreparacion
            : null;

        if (bloqueoPreparacion) {
            const valorVencimiento = bloqueoPreparacion.venceEn;
            const fechaVencimiento =
                valorVencimiento && typeof valorVencimiento.toDate === "function"
                    ? valorVencimiento.toDate()
                    : valorVencimiento instanceof Date
                        ? valorVencimiento
                        : null;

            if (
                !fechaVencimiento ||
                fechaVencimiento.getTime() > Date.now()
            ) {
                return res.status(423).json({
                    error: "Hay una preparación de asignaciones en curso. Intenta nuevamente cuando termine."
                });
            }
        }

        const detalle = {
            ciclos: 0,
            indicesCiclos: 0,
            membresias: 0,
            asignacionesIndividuales: 0,
            exclusionesGrupales: 0,
            bloqueos: 0,
            cuentaAuth: false,
            perfilFirestore: false
        };

        // Obtener únicamente los ciclos que pertenecen al alumno.
        const ciclosSnap = await db
            .collection("ciclos_examen_estudiantes")
            .where("estudianteUid", "==", estudianteUid)
            .get();

        // Obtener únicamente sus índices de ciclos activos.
        const indicesSnap = await db
            .collection("ciclos_examen_activos")
            .where("estudianteUid", "==", estudianteUid)
            .get();

        // Obtener sus membresías, sin eliminar los grupos.
        const membresiasSnap = await db
            .collectionGroup("integrantes")
            .where("uid", "==", estudianteUid)
            .get();

        // Obtener solo sus asignaciones individuales.
        const asignacionesSnap = await db
            .collection("asignaciones_examenes")
            .where("tipoDestinatario", "==", "estudiante")
            .where("destinatarioId", "==", estudianteUid)
            .get();

        // Obtener sus exclusiones en asignaciones grupales.
        const exclusionesSnap = await db
            .collectionGroup("exclusiones")
            .where("uid", "==", estudianteUid)
            .get();

        // Comprobar las asignaciones grupales antes de retirar exclusiones.
        const exclusionesGrupales = [];

        for (const exclusionDoc of exclusionesSnap.docs) {
            const referenciaAsignacion = exclusionDoc.ref.parent.parent;

            if (!referenciaAsignacion) continue;

            const asignacionSnap = await referenciaAsignacion.get();

            if (
                asignacionSnap.exists &&
                asignacionSnap.data().tipoDestinatario === "grupo"
            ) {
                exclusionesGrupales.push(exclusionDoc.ref);
            }
        }

        // Calcular y verificar los bloqueos de las asignaciones individuales.
        const bloqueosIndividuales = [];

        for (const asignacionDoc of asignacionesSnap.docs) {
            const datos = asignacionDoc.data();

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

            const bloqueoSnap = await referenciaBloqueo.get();

            if (
                bloqueoSnap.exists &&
                bloqueoSnap.data().asignacionId === asignacionDoc.id
            ) {
                bloqueosIndividuales.push(referenciaBloqueo);
            }
        }

        // Eliminar ciclos con todas sus subcolecciones:
        // intentos, respuestas, preguntas y calificaciones.
        for (const cicloDoc of ciclosSnap.docs) {
            await db.recursiveDelete(cicloDoc.ref);
            detalle.ciclos++;
        }

        // Eliminar exclusivamente los índices del alumno.
        for (const indiceDoc of indicesSnap.docs) {
            await indiceDoc.ref.delete();
            detalle.indicesCiclos++;
        }

        // Retirar sus documentos de pertenencia a grupos.
        for (const membresiaDoc of membresiasSnap.docs) {
            await membresiaDoc.ref.delete();
            detalle.membresias++;
        }

        // Retirar sus exclusiones, sin modificar las asignaciones grupales.
        for (const exclusionRef of exclusionesGrupales) {
            await exclusionRef.delete();
            detalle.exclusionesGrupales++;
        }

        // Eliminar los bloqueos verificados y las asignaciones individuales.
        for (const bloqueoRef of bloqueosIndividuales) {
            await bloqueoRef.delete();
            detalle.bloqueos++;
        }

        for (const asignacionDoc of asignacionesSnap.docs) {
            await db.recursiveDelete(asignacionDoc.ref);
            detalle.asignacionesIndividuales++;
        }

        // Eliminar la cuenta de acceso. Si ya no existe, continuar
        // para permitir completar un borrado que hubiera quedado parcial.
        try {
            await auth.deleteUser(estudianteUid);
            detalle.cuentaAuth = true;
        } catch (errorAuth) {
            if (errorAuth.code !== "auth/user-not-found") {
                throw errorAuth;
            }
        }

        // El perfil se elimina al final.
        await referenciaUsuario.delete();
        detalle.perfilFirestore = true;

        return res.status(200).json({
            mensaje: "El alumno y sus datos exclusivos fueron eliminados.",
            estudianteUid,
            detalle
        });

    } catch (error) {
        console.error("Error al eliminar alumno:", error);

        return res.status(500).json({
            error: "No se pudo completar el borrado del alumno. Puede haber quedado una operación parcial; revisa los datos antes de reintentar."
        });
    }
});

// BORRADO DEFINITIVO DE UN CAMPO DE ESTUDIO Y TODOS SUS DATOS.
router.delete("/campo-estudio/:campoId", verificarDocente, async (req, res) => {
    const campoEstudioId = texto(req.params.campoId);

    if (!campoEstudioId || !validarId(campoEstudioId)) {
        return res.status(400).json({
            error: "El identificador del campo de estudio no es válido."
        });
    }

    try {
        const referenciaCampo = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnap = await referenciaCampo.get();

        if (!campoSnap.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        if (campoSnap.data().creadoPor !== req.usuario.uid) {
            return res.status(403).json({
                error: "No tienes autorización para eliminar este campo de estudio."
            });
        }

        const referenciaCoordinacion = db
            .collection("coordinacion_asignaciones_examenes")
            .doc("global");

        const coordinacionSnap = await referenciaCoordinacion.get();
        const bloqueoPreparacion = coordinacionSnap.exists
            ? coordinacionSnap.data().bloqueoPreparacion
            : null;

        if (bloqueoPreparacion) {
            const venceEn = bloqueoPreparacion.venceEn;
            const fechaVencimiento = venceEn && typeof venceEn.toDate === "function"
                ? venceEn.toDate()
                : venceEn instanceof Date
                    ? venceEn
                    : null;

            if (!fechaVencimiento || fechaVencimiento.getTime() > Date.now()) {
                return res.status(423).json({
                    error: "No se puede eliminar el campo mientras se prepara una asignación de exámenes."
                });
            }
        }

        const ciclosSnap = await db
            .collection("ciclos_examen_estudiantes")
            .where("campoEstudioId", "==", campoEstudioId)
            .get();

        const intentosActivos = [];

        for (const cicloDoc of ciclosSnap.docs) {
            const intentoId = texto(cicloDoc.data().intentoEnCursoId);

            if (!intentoId) continue;

            if (!validarId(intentoId)) {
                throw new Error("Se encontró un identificador de intento no válido.");
            }

            const intentoSnap = await cicloDoc.ref
                .collection("intentos")
                .doc(intentoId)
                .get();

            if (intentoSnap.exists && intentoSnap.data().estado === "en_curso") {
                intentosActivos.push(intentoId);
            }
        }

        if (intentosActivos.length > 0) {
            return res.status(409).json({
                error: "No se puede eliminar el campo porque hay estudiantes presentando exámenes en este momento.",
                intentosEnCurso: intentosActivos.length
            });
        }

        const [
            asignacionesSnap,
            indicesAsignacionesSnap,
            indicesCiclosSnap
        ] = await Promise.all([
            db.collection("asignaciones_examenes")
                .where("campoEstudioId", "==", campoEstudioId).get(),
            db.collection("asignaciones_examenes_activas")
                .where("campoEstudioId", "==", campoEstudioId).get(),
            db.collection("ciclos_examen_activos")
                .where("campoEstudioId", "==", campoEstudioId).get()
        ]);

        for (const documento of asignacionesSnap.docs) {
            await db.recursiveDelete(documento.ref);
        }

        for (const documento of indicesAsignacionesSnap.docs) {
            await documento.ref.delete();
        }

        for (const documento of ciclosSnap.docs) {
            await db.recursiveDelete(documento.ref);
        }

        for (const documento of indicesCiclosSnap.docs) {
            await documento.ref.delete();
        }

        await db.recursiveDelete(referenciaCampo);

        return res.status(200).json({
            mensaje: "El campo de estudio y sus datos asociados fueron eliminados correctamente.",
            detalle: {
                camposEstudio: 1,
                asignaciones: asignacionesSnap.size,
                indicesAsignaciones: indicesAsignacionesSnap.size,
                ciclos: ciclosSnap.size,
                indicesCiclos: indicesCiclosSnap.size
            }
        });

    } catch (error) {
        console.error("Error al eliminar campo de estudio:", error);

        return res.status(500).json({
            error: "El borrado pudo quedar parcialmente ejecutado. Revisa los datos antes de volver a intentarlo."
        });
    }
});

// BORRADO DEFINITIVO DE UN EXAMEN Y TODOS SUS DATOS ASOCIADOS.
router.delete("/examen/:campoId/:examenId", verificarDocente, async (req, res) => {
    const campoEstudioId = texto(req.params.campoId);
    const examenId = texto(req.params.examenId);

    if (
        !campoEstudioId ||
        !examenId ||
        !validarId(campoEstudioId) ||
        !validarId(examenId)
    ) {
        return res.status(400).json({
            error: "Los identificadores del campo o del examen no son validos."
        });
    }

    try {
        const referenciaCampo = db
            .collection("campos_estudio")
            .doc(campoEstudioId);

        const referenciaExamen = referenciaCampo
            .collection("examenes")
            .doc(examenId);

        const [campoSnap, examenSnap] = await Promise.all([
            referenciaCampo.get(),
            referenciaExamen.get()
        ]);

        if (!campoSnap.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        if (campoSnap.data().creadoPor !== req.usuario.uid) {
            return res.status(403).json({
                error: "No tienes autorizacion para eliminar este examen."
            });
        }

        if (!examenSnap.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe."
            });
        }

        // Evitar el borrado mientras se prepara una asignacion.
        const referenciaCoordinacion = db
            .collection("coordinacion_asignaciones_examenes")
            .doc("global");

        const coordinacionSnap = await referenciaCoordinacion.get();
        const bloqueoPreparacion = coordinacionSnap.exists
            ? coordinacionSnap.data().bloqueoPreparacion
            : null;

        if (bloqueoPreparacion) {
            const venceEn = bloqueoPreparacion.venceEn;
            const fechaVencimiento =
                venceEn && typeof venceEn.toDate === "function"
                    ? venceEn.toDate()
                    : venceEn instanceof Date
                        ? venceEn
                        : null;

            if (
                !fechaVencimiento ||
                !Number.isFinite(fechaVencimiento.getTime()) ||
                fechaVencimiento.getTime() > Date.now()
            ) {
                return res.status(423).json({
                    error: "No se puede eliminar el examen mientras se prepara una asignacion."
                });
            }
        }

        // Convertir fechas de Firestore o fechas convencionales.
        const convertirFechaLocal = valor => {
            let fecha = null;

            if (valor && typeof valor.toDate === "function") {
                fecha = valor.toDate();
            } else if (valor instanceof Date) {
                fecha = valor;
            } else if (
                typeof valor === "string" ||
                typeof valor === "number"
            ) {
                fecha = new Date(valor);
            }

            return fecha instanceof Date &&
                Number.isFinite(fecha.getTime())
                ? fecha
                : null;
        };

        // Consultar por campo y filtrar por examen para evitar
        // depender de indices compuestos adicionales.
        const [
            asignacionesCampoSnap,
            ciclosCampoSnap,
            indicesAsignacionesCampoSnap,
            indicesCiclosCampoSnap
        ] = await Promise.all([
            db.collection("asignaciones_examenes")
                .where("campoEstudioId", "==", campoEstudioId)
                .get(),

            db.collection("ciclos_examen_estudiantes")
                .where("campoEstudioId", "==", campoEstudioId)
                .get(),

            db.collection("asignaciones_examenes_activas")
                .where("campoEstudioId", "==", campoEstudioId)
                .get(),

            db.collection("ciclos_examen_activos")
                .where("campoEstudioId", "==", campoEstudioId)
                .get()
        ]);

        const asignaciones = asignacionesCampoSnap.docs.filter(
            documento => documento.data().examenId === examenId
        );

        const ciclos = ciclosCampoSnap.docs.filter(
            documento => documento.data().examenId === examenId
        );

        const indicesAsignaciones =
            indicesAsignacionesCampoSnap.docs.filter(
                documento => documento.data().examenId === examenId
            );

        const indicesCiclos = indicesCiclosCampoSnap.docs.filter(
            documento => documento.data().examenId === examenId
        );

        const ahora = Date.now();

        // NIVEL 1: comprobar que no haya asignaciones vigentes.
        for (const asignacionDoc of asignaciones) {
            const datos = asignacionDoc.data();

            if (datos.estado !== "activa") continue;

            const fechaFin = convertirFechaLocal(datos.fechaHoraFin);

            // Una fecha ausente o invalida bloquea el borrado.
            if (!fechaFin) {
                return res.status(409).json({
                    error: "No se puede determinar con seguridad la fecha de finalizacion de una asignacion activa.",
                    asignacionId: asignacionDoc.id
                });
            }

            if (fechaFin.getTime() > ahora) {
                return res.status(409).json({
                    error: "No se puede eliminar el examen porque todavia existe un periodo de presentacion vigente.",
                    asignacionId: asignacionDoc.id
                });
            }
        }

        // NIVEL 2: comprobar intentos en curso y oportunidades pendientes.
        let intentosEnCurso = 0;
        let ciclosConOportunidades = 0;

        for (const cicloDoc of ciclos) {
            const datos = cicloDoc.data();
            const intentoId = texto(datos.intentoEnCursoId);

            if (intentoId) {
                if (!validarId(intentoId)) {
                    return res.status(409).json({
                        error: "Se encontro un identificador de intento no valido. No se puede garantizar un borrado seguro."
                    });
                }

                const intentoSnap = await cicloDoc.ref
                    .collection("intentos")
                    .doc(intentoId)
                    .get();

                if (
                    intentoSnap.exists &&
                    intentoSnap.data().estado === "en_curso"
                ) {
                    intentosEnCurso++;
                }
            }

            if (datos.estado !== "activo") continue;

            const fechaCaducidad = convertirFechaLocal(
                datos.fechaCaducidad
            );

            if (!fechaCaducidad) {
                return res.status(409).json({
                    error: "Un ciclo activo tiene una fecha de caducidad ausente o invalida. No se puede garantizar que el estudiante haya perdido su oportunidad.",
                    cicloId: cicloDoc.id
                });
            }

            // Un ciclo vencido ya no ofrece oportunidades futuras.
            if (fechaCaducidad.getTime() <= ahora) continue;

            const permitidos = datos.intentosPermitidos;
            const consumidos = datos.intentosConsumidos;

            if (
                !Number.isInteger(permitidos) ||
                permitidos < 1 ||
                !Number.isInteger(consumidos) ||
                consumidos < 0
            ) {
                return res.status(409).json({
                    error: "La configuracion de intentos de un ciclo activo no es valida. No se puede garantizar un borrado seguro.",
                    cicloId: cicloDoc.id
                });
            }

            if (consumidos < permitidos) {
                ciclosConOportunidades++;
            }
        }

        if (intentosEnCurso > 0) {
            return res.status(409).json({
                error: "No se puede eliminar el examen porque hay estudiantes presentandolo en este momento.",
                intentosEnCurso
            });
        }

        if (ciclosConOportunidades > 0) {
            return res.status(409).json({
                error: "No se puede eliminar el examen porque hay estudiantes con oportunidades de presentacion pendientes.",
                ciclosConOportunidades
            });
        }

        // NIVEL 3: todas las comprobaciones han sido superadas.
        // Eliminar asignaciones y sus exclusiones.
        for (const documento of asignaciones) {
            await db.recursiveDelete(documento.ref);
        }

        // Eliminar indices de asignaciones.
        for (const documento of indicesAsignaciones) {
            await documento.ref.delete();
        }

        // Eliminar ciclos, intentos, preguntas, respuestas y calificaciones.
        for (const documento of ciclos) {
            await db.recursiveDelete(documento.ref);
        }

        // Eliminar indices de ciclos.
        for (const documento of indicesCiclos) {
            await documento.ref.delete();
        }

        // Eliminar el examen y todas sus subcolecciones.
        await db.recursiveDelete(referenciaExamen);

        return res.status(200).json({
            mensaje: "El examen y todos sus datos asociados fueron eliminados definitivamente.",
            detalle: {
                examenes: 1,
                asignaciones: asignaciones.length,
                indicesAsignaciones: indicesAsignaciones.length,
                ciclos: ciclos.length,
                indicesCiclos: indicesCiclos.length
            }
        });

    } catch (error) {
        console.error("Error al eliminar examen:", error);

        return res.status(500).json({
            error: "No se pudo completar el borrado del examen. La operacion pudo quedar parcialmente ejecutada; revisa los datos antes de reintentar."
        });
    }
});
router.delete("/intento", verificarDocente, async (req, res) => {
    try {
        const estudianteUid = texto(req.body?.estudianteUid);
        const campoEstudioId = texto(req.body?.campoEstudioId);
        const examenId = texto(req.body?.examenId);
        const cicloId = texto(req.body?.cicloId);
        const intentoId = texto(req.body?.intentoId);

        const identificadores = [
            estudianteUid,
            campoEstudioId,
            examenId,
            cicloId,
            intentoId
        ];

        if (identificadores.some(id => !id || !validarId(id))) {
            return res.status(400).json({
                error: "Los identificadores enviados son incompletos o inválidos."
            });
        }

        const referenciaCiclo = db
            .collection("ciclos_examen_estudiantes")
            .doc(cicloId);

        const referenciaIntento = referenciaCiclo
            .collection("intentos")
            .doc(intentoId);

        const resultado = await db.runTransaction(async transaccion => {
            const [cicloSnapshot, intentoSnapshot] = await Promise.all([
                transaccion.get(referenciaCiclo),
                transaccion.get(referenciaIntento)
            ]);

            if (!cicloSnapshot.exists || !intentoSnapshot.exists) {
                return {
                    correcto: false,
                    estado: 404,
                    error: "El ciclo o el intento seleccionado no existe."
                };
            }

            const datosCiclo = cicloSnapshot.data();
            const datosIntento = intentoSnapshot.data();

            if (
                datosCiclo.estudianteUid !== estudianteUid ||
                datosCiclo.campoEstudioId !== campoEstudioId ||
                datosCiclo.examenId !== examenId ||
                datosIntento.estudianteUid !== estudianteUid ||
                datosIntento.cicloId !== cicloId
            ) {
                return {
                    correcto: false,
                    estado: 409,
                    error: "El intento no corresponde al estudiante, examen y ciclo seleccionados."
                };
            }

            // Una petición anterior ya descontó el intento.
            // Solo falta completar la eliminación física.
            if (datosIntento.estado === "eliminando") {
                return {
                    correcto: true,
                    recuperacion: true,
                    contadorDescontado: false
                };
            }

            if (
                datosCiclo.estado !== "revocado" &&
                datosIntento.estado !== "perdido_conexion"
            ) {
                const fechaCaducidad = convertirFechaLocal(
                    datosCiclo.fechaCaducidad
                );

                if (!fechaCaducidad || fechaCaducidad.getTime() > Date.now()) {
                    return {
                        correcto: false,
                        estado: 409,
                        error: "No se pueden eliminar intentos mientras el ciclo siga vigente o su fecha de caducidad no sea válida."
                    };
                }
            }

            if (
                datosCiclo.estado !== "revocado" &&
                (
                    datosIntento.estado === "en_curso" ||
                    datosCiclo.intentoEnCursoId === intentoId
                )
            ) {
                return {
                    correcto: false,
                    estado: 409,
                    error: "No se puede eliminar un intento que está en curso."
                };
            }

            const intentosConsumidos = datosCiclo.intentosConsumidos;
            const descontarContador =
                Number.isInteger(intentosConsumidos) &&
                intentosConsumidos > 0;

            // Marcar primero el intento para impedir un doble descuento.
            transaccion.update(referenciaIntento, {
                estado: "eliminando",
                fechaEliminacion: FieldValue.serverTimestamp()
            });

            // Descontar únicamente si existe un contador positivo válido.
            if (descontarContador) {
                transaccion.update(referenciaCiclo, {
                    intentosConsumidos: intentosConsumidos - 1,
                    fechaUltimaActualizacion: FieldValue.serverTimestamp()
                });
            }

            return {
                correcto: true,
                recuperacion: false,
                contadorDescontado: descontarContador
            };
        });

        if (!resultado.correcto) {
            return res.status(resultado.estado).json({
                error: resultado.error
            });
        }

        // Elimina el intento y todas sus subcolecciones:
        // preguntas, respuestas y calificación.
        await db.recursiveDelete(referenciaIntento);

        return res.status(200).json({
            mensaje: "El intento y sus datos asociados fueron eliminados definitivamente.",
            detalle: {
                intentosEliminados: 1,
                contadorDescontado: Boolean(resultado.contadorDescontado),
                cicloId,
                intentoId
            }
        });

    } catch (error) {
        console.error("Error al eliminar intento:", error);

        return res.status(500).json({
            error: "No se pudo completar el borrado del intento. Si quedó marcado como eliminando, puedes repetir la operación para completar la eliminación sin descontar otro intento."
        });
    }
});
module.exports = router;