const express = require("express");
const crypto = require("crypto");
const { getFirestore } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarEstudiante = require("../middleware/verificar-estudiante");

const router = express.Router();
const db = getFirestore(app);

function convertirFechaTimestamp(valor) {
    if (!valor) return null;

    let fecha;

    if (typeof valor.toDate === "function") {
        fecha = valor.toDate();
    } else if (valor instanceof Date) {
        fecha = valor;
    } else {
        fecha = new Date(valor);
    }

    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

router.get("/", verificarEstudiante, async (req, res) => {
    try {
        const estudianteUid = req.usuario.uid;
        const ahora = Date.now();

        const [
            asignacionesSnapshot,
            membresiasSnapshot,
            exclusionesSnapshot
        ] = await Promise.all([
            db.collection("asignaciones_examenes")
                .where("estado", "==", "activa")
                .get(),

            db.collectionGroup("integrantes")
                .where("uid", "==", estudianteUid)
                .get(),

            db.collectionGroup("exclusiones")
                .where("uid", "==", estudianteUid)
                .get()
        ]);

        // Identificar los grupos a los que pertenece actualmente
        // el estudiante y comprobar que estén activos.
        const gruposActivos = new Set();

        await Promise.all(
            membresiasSnapshot.docs.map(async (membresia) => {
                const referenciaGrupo =
                    membresia.ref.parent.parent;

                if (
                    !referenciaGrupo ||
                    referenciaGrupo.parent.id !== "grupos"
                ) {
                    return;
                }

                const documentoGrupo = await referenciaGrupo.get();

                if (
                    documentoGrupo.exists &&
                    documentoGrupo.data().estado === "activo"
                ) {
                    gruposActivos.add(referenciaGrupo.id);
                }
            })
        );

        // Identificar las asignaciones que excluyen al estudiante.
        const asignacionesExcluidas = new Set(
            exclusionesSnapshot.docs
                .map(documento => documento.ref.parent.parent)
                .filter(referencia => referencia !== null)
                .map(referencia => referencia.id)
        );

        // Conservar las asignaciones individuales y las grupales
        // activas que no excluyan al estudiante.
        const asignacionesAplicables = asignacionesSnapshot.docs
            .filter(documento => {
                const asignacion = documento.data();

                if (asignacion.tipoDestinatario === "estudiante") {
                    return asignacion.destinatarioId === estudianteUid;
                }

                if (asignacion.tipoDestinatario === "grupo") {
                    return (
                        gruposActivos.has(asignacion.destinatarioId) &&
                        !asignacionesExcluidas.has(documento.id)
                    );
                }

                return false;
            })
            .map(documento => documento.data());
        const examenesUnicos = new Map();

        asignacionesAplicables.forEach((asignacion) => {
            const clave = `${asignacion.campoEstudioId}:${asignacion.examenId}`;

            if (!examenesUnicos.has(clave)) {
                examenesUnicos.set(clave, asignacion);
            }
        });
        // Consultar los documentos actuales de cada examen.
        const resultados = await Promise.all(
            Array.from(examenesUnicos.values()).map(
                async (asignacion) => {
                    const {
                        campoEstudioId,
                        examenId
                    } = asignacion;

                    const referenciaCampo = db
                        .collection("campos_estudio")
                        .doc(campoEstudioId);

                    const referenciaExamen = referenciaCampo
                        .collection("examenes")
                        .doc(examenId);

                    const [
                        documentoCampo,
                        documentoExamen
                    ] = await Promise.all([
                        referenciaCampo.get(),
                        referenciaExamen.get()
                    ]);

                    // No mostrar exámenes eliminados o no publicados.
                    if (
                        !documentoExamen.exists ||
                        documentoExamen.data().estado !== "publicado"
                    ) {
                        return null;
                    }

                    const datosExamen = documentoExamen.data();
                    const configuracion = datosExamen.configuracion || {};

                    const fechaInicio = convertirFechaTimestamp(
                        asignacion.fechaHoraInicio ?? configuracion.fechaHoraInicio
                    );

                    const fechaFin = convertirFechaTimestamp(
                        asignacion.fechaHoraFin ?? configuracion.fechaHoraFin
                    );

                    let estadoDisponibilidad;

                    if (
                        !fechaInicio ||
                        !fechaFin ||
                        fechaFin.getTime() <= fechaInicio.getTime()
                    ) {
                        estadoDisponibilidad = "configuracion_incompleta";
                    } else if (ahora < fechaInicio.getTime()) {
                        estadoDisponibilidad = "pendiente";
                    } else if (ahora > fechaFin.getTime()) {
                        estadoDisponibilidad = "vencido";
                    } else {
                        estadoDisponibilidad = "activo";
                    }

                    const claveCicloActivo = crypto
                        .createHash("sha256")
                        .update(JSON.stringify([
                            estudianteUid,
                            campoEstudioId,
                            examenId
                        ]))
                        .digest("hex");

                    const indiceCicloSnapshot = await db
                        .collection("ciclos_examen_activos")
                        .doc(claveCicloActivo)
                        .get();

                    let intentosConsumidos = 0;

                    if (indiceCicloSnapshot.exists) {
                        const datosIndice = indiceCicloSnapshot.data();

                        if (datosIndice.cicloId) {
                            const cicloSnapshot = await db
                                .collection("ciclos_examen_estudiantes")
                                .doc(datosIndice.cicloId)
                                .get();

                            if (cicloSnapshot.exists) {
                                const datosCiclo = cicloSnapshot.data();

                                if (
                                    datosCiclo.estado === "activo" &&
                                    Number.isInteger(datosCiclo.intentosConsumidos) &&
                                    datosCiclo.intentosConsumidos >= 0
                                ) {
                                    intentosConsumidos =
                                        datosCiclo.intentosConsumidos;
                                }
                            }
                        }
                    }
                    return {
                        campoEstudioId,
                        nombreCampoEstudio:
                            asignacion.nombreCampoEstudio ||
                            (
                                documentoCampo.exists
                                    ? documentoCampo.data().nombre
                                    : ""
                            ) ||
                            "Campo no disponible",

                        examenId,
                        intentosPermitidos:
                            asignacion.intentosPermitidos ??
                            configuracion.intentosPermitidos ??
                            null,
                        intentosConsumidos,
                        nombreExamen:
                            asignacion.nombreExamen ||
                            datosExamen.nombre ||
                            "Examen no disponible",

                        fechaHoraInicio:
                            fechaInicio
                                ? fechaInicio.toISOString()
                                : null,

                        fechaHoraFin:
                            fechaFin
                                ? fechaFin.toISOString()
                                : null,

                        estadoDisponibilidad
                    };
                }
            )
        );

        const examenes = resultados
            .filter(Boolean)
            .sort((a, b) => {
                const fechaA = a.fechaHoraInicio
                    ? Date.parse(a.fechaHoraInicio)
                    : Number.MAX_SAFE_INTEGER;

                const fechaB = b.fechaHoraInicio
                    ? Date.parse(b.fechaHoraInicio)
                    : Number.MAX_SAFE_INTEGER;

                return fechaA - fechaB;
            });

        return res.status(200).json({
            total: examenes.length,
            examenes
        });

    } catch (error) {
        console.error(
            "Error al consultar los exámenes del estudiante:",
            error.message
        );

        return res.status(500).json({
            error: "No se pudieron consultar los exámenes asignados."
        });
    }
});

module.exports = router;