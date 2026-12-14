const express = require("express");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");

const router = express.Router();
const db = getFirestore(app);

const referenciaCoordinacionGlobal = db
    .collection("coordinacion_asignaciones_examenes")
    .doc("global");

// Normaliza nombres para detectar duplicados sin distinguir
// mayúsculas, minúsculas ni tildes.
function normalizarNombre(nombre) {
    return nombre
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");
}

// GET: consultar todos los grupos.
router.get("/", verificarDocente, async (req, res) => {
    try {
        const consulta = await db.collection("grupos").get();

        const grupos = consulta.docs.map((documento) => ({
            id: documento.id,
            ...documento.data()
        }));

        grupos.sort((a, b) =>
            (a.nombre || "").localeCompare(b.nombre || "", "es", {
                sensitivity: "base"
            })
        );

        return res.status(200).json({
            total: grupos.length,
            grupos
        });

    } catch (error) {
        console.error("Error al consultar grupos:", error.message);

        return res.status(500).json({
            error: "No se pudieron consultar los grupos."
        });
    }
});

// POST: crear un grupo.
router.post("/", verificarDocente, async (req, res) => {
    try {
        const nombre = typeof req.body.nombre === "string"
            ? req.body.nombre.trim()
            : "";

        if (nombre.length < 2 || nombre.length > 80) {
            return res.status(400).json({
                error: "El nombre del grupo debe tener entre 2 y 80 caracteres."
            });
        }

        const nombreNormalizado = normalizarNombre(nombre);

        const duplicado = await db.collection("grupos")
            .where("nombreNormalizado", "==", nombreNormalizado)
            .limit(1)
            .get();

        if (!duplicado.empty) {
            return res.status(409).json({
                error: "Ya existe un grupo con ese nombre."
            });
        }

        const nuevoGrupo = {
            nombre,
            nombreNormalizado,
            estado: "activo",
            creadoPor: req.usuario.uid,
            fechaCreacion: FieldValue.serverTimestamp()
        };

        const referencia = await db.collection("grupos").add(nuevoGrupo);

        return res.status(201).json({
            mensaje: "Grupo creado correctamente.",
            grupo: {
                id: referencia.id,
                ...nuevoGrupo
            }
        });

    } catch (error) {
        console.error("Error al crear grupo:", error.message);

        return res.status(500).json({
            error: "No se pudo crear el grupo."
        });
    }
});

// GET: consultar los estudiantes integrantes de un grupo.
router.get("/:grupoId/integrantes", verificarDocente, async (req, res) => {
    try {
        const { grupoId } = req.params;

        const referenciaGrupo = db.collection("grupos").doc(grupoId);
        const documentoGrupo = await referenciaGrupo.get();

        if (!documentoGrupo.exists) {
            return res.status(404).json({
                error: "El grupo solicitado no existe."
            });
        }

        const consulta = await referenciaGrupo
            .collection("integrantes")
            .get();

        const integrantes = await Promise.all(
            consulta.docs.map(async (documento) => {
                const estudiante = await db.collection("usuarios")
                    .doc(documento.id)
                    .get();

                if (!estudiante.exists) {
                    return null;
                }

                const datos = estudiante.data();

                return {
                    uid: documento.id,
                    nombre: datos.nombre || "",
                    apellido: datos.apellido || "",
                    correo: datos.correo || "",
                    cedula: datos.cedula || "",
                    estado: datos.estado || "",
                    fechaAsignacion: documento.data().fechaAsignacion || null
                };
            })
        );

        const estudiantes = integrantes
            .filter(Boolean)
            .sort((a, b) => {
                const apellido = a.apellido.localeCompare(
                    b.apellido,
                    "es",
                    { sensitivity: "base" }
                );

                return apellido !== 0
                    ? apellido
                    : a.nombre.localeCompare(b.nombre, "es", {
                        sensitivity: "base"
                    });
            });

        return res.status(200).json({
            grupo: {
                id: documentoGrupo.id,
                nombre: documentoGrupo.data().nombre
            },
            total: estudiantes.length,
            estudiantes
        });

    } catch (error) {
        console.error("Error al consultar integrantes:", error.message);

        return res.status(500).json({
            error: "No se pudieron consultar los integrantes del grupo."
        });
    }
});

// POST: asignar uno o varios estudiantes a un grupo.
router.post("/:grupoId/integrantes", verificarDocente, async (req, res) => {
    try {
        const { grupoId } = req.params;
        const uids = req.body.uids;

        if (
            !Array.isArray(uids) ||
            uids.length === 0 ||
            uids.length > 100 ||
            uids.some((uid) => typeof uid !== "string" || !uid.trim())
        ) {
            return res.status(400).json({
                error: "Debes proporcionar entre 1 y 100 UID de estudiantes válidos."
            });
        }

        const uidsUnicos = [...new Set(uids.map((uid) => uid.trim()))];

        const referenciaGrupo = db.collection("grupos").doc(grupoId);
        const documentoGrupo = await referenciaGrupo.get();

        if (!documentoGrupo.exists) {
            return res.status(404).json({
                error: "El grupo solicitado no existe."
            });
        }

        const resultados = [];

        for (const uid of uidsUnicos) {
            const referenciaUsuario = db.collection("usuarios").doc(uid);
            const referenciaIntegrante = referenciaGrupo
                .collection("integrantes")
                .doc(uid);

            const resultado = await db.runTransaction(async (transaccion) => {
                const coordinacionSnap = await transaccion.get(referenciaCoordinacionGlobal);
                const bloqueoPreparacion = coordinacionSnap.data()?.bloqueoPreparacion;

                if (bloqueoPreparacion) {
                    const venceEn = bloqueoPreparacion.venceEn?.toDate
                        ? bloqueoPreparacion.venceEn.toDate()
                        : new Date(bloqueoPreparacion.venceEn);

                    if (
                        Number.isNaN(venceEn.getTime()) ||
                        venceEn.getTime() > Date.now()
                    ) {
                        return {
                            uid,
                            estado: "bloqueada_por_preparacion"
                        };
                    }
                }

                const usuario = await transaccion.get(referenciaUsuario);
                const integrante = await transaccion.get(referenciaIntegrante);

                if (
                    !usuario.exists ||
                    usuario.data().rol !== "estudiante"
                ) {
                    return {
                        uid,
                        estado: "no_valido"
                    };
                }

                if (integrante.exists) {
                    return {
                        uid,
                        estado: "ya_asignado"
                    };
                }

                transaccion.set(referenciaCoordinacionGlobal, {
                    ultimaActualizacion: FieldValue.serverTimestamp()
                }, { merge: true });

                transaccion.create(referenciaIntegrante, {
                    uid,
                    fechaAsignacion: FieldValue.serverTimestamp(),
                    asignadoPor: req.usuario.uid
                });

                return {
                    uid,
                    estado: "asignado"
                };
            });

            resultados.push(resultado);
        }
        if (resultados.some(r => r.estado === "bloqueada_por_preparacion")) {
            return res.status(423).json({
                error: "Hay una asignación en preparación. Intenta nuevamente cuando termine."
            });
        }

        const asignados = resultados.filter(
            (resultado) => resultado.estado === "asignado"
        ).length;

        const yaAsignados = resultados.filter(
            (resultado) => resultado.estado === "ya_asignado"
        ).length;

        const noValidos = resultados.filter(
            (resultado) => resultado.estado === "no_valido"
        ).length;

        return res.status(200).json({
            mensaje: "Proceso de asignación finalizado.",
            asignados,
            yaAsignados,
            noValidos
        });

    } catch (error) {
        console.error("Error al asignar estudiantes:", error.message);

        return res.status(500).json({
            error: "No se pudieron asignar los estudiantes al grupo."
        });
    }
});

// DELETE: desasignar uno o varios estudiantes de un grupo.
router.delete("/:grupoId/integrantes", verificarDocente, async (req, res) => {
    try {
        const { grupoId } = req.params;
        const uids = req.body.uids;

        if (
            !Array.isArray(uids) ||
            uids.length === 0 ||
            uids.length > 100 ||
            uids.some((uid) => typeof uid !== "string" || !uid.trim())
        ) {
            return res.status(400).json({
                error: "Debes proporcionar entre 1 y 100 UID de estudiantes válidos."
            });
        }

        const uidsUnicos = [...new Set(uids.map((uid) => uid.trim()))];

        const referenciaGrupo = db.collection("grupos").doc(grupoId);
        const documentoGrupo = await referenciaGrupo.get();

        if (!documentoGrupo.exists) {
            return res.status(404).json({
                error: "El grupo solicitado no existe."
            });
        }

        const resultados = [];

        for (const uid of uidsUnicos) {
            const referenciaIntegrante = referenciaGrupo
                .collection("integrantes")
                .doc(uid);

            const resultado = await db.runTransaction(async (transaccion) => {
                const coordinacionSnap = await transaccion.get(referenciaCoordinacionGlobal);
                const bloqueoPreparacion = coordinacionSnap.data()?.bloqueoPreparacion;

                if (bloqueoPreparacion) {
                    const venceEn = bloqueoPreparacion.venceEn?.toDate
                        ? bloqueoPreparacion.venceEn.toDate()
                        : new Date(bloqueoPreparacion.venceEn);

                    if (
                        Number.isNaN(venceEn.getTime()) ||
                        venceEn.getTime() > Date.now()
                    ) {
                        return {
                            uid,
                            estado: "bloqueada_por_preparacion"
                        };
                    }
                }

                const integrante = await transaccion.get(referenciaIntegrante);

                if (!integrante.exists) {
                    return {
                        uid,
                        estado: "no_pertenecia"
                    };
                }

                transaccion.set(referenciaCoordinacionGlobal, {
                    ultimaActualizacion: FieldValue.serverTimestamp()
                }, { merge: true });

                transaccion.delete(referenciaIntegrante);

                return {
                    uid,
                    estado: "desasignado"
                };
            });

            resultados.push(resultado);
        }
        if (resultados.some(r => r.estado === "bloqueada_por_preparacion")) {
            return res.status(423).json({
                error: "Hay una asignación en preparación. Intenta nuevamente cuando termine."
            });
        }

        const desasignados = resultados.filter(
            (resultado) => resultado.estado === "desasignado"
        ).length;

        const noPertenecian = resultados.filter(
            (resultado) => resultado.estado === "no_pertenecia"
        ).length;

        return res.status(200).json({
            mensaje: "Proceso de desasignación finalizado.",
            desasignados,
            noPertenecian
        });

    } catch (error) {
        console.error("Error al desasignar estudiantes:", error.message);

        return res.status(500).json({
            error: "No se pudieron desasignar los estudiantes del grupo."
        });
    }
});
module.exports = router;