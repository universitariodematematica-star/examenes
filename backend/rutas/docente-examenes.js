const express = require("express");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");
const { validarConfiguracionPublicacion } = require("../utils/motor-validacion-publicacion");

const { isDeepStrictEqual } = require("node:util");

const router = express.Router();
const db = getFirestore(app);

function obtenerValorConfiguracion(datos, ruta) {
    return ruta.split(".").reduce((valor, segmento) =>
        valor && typeof valor === "object" ? valor[segmento] : undefined,
    datos);
}

async function actualizarConfiguracionExamen(examenRef, actualizaciones) {
    return await db.runTransaction(async (transaction) => {
        const examenSnapshot = await transaction.get(examenRef);

        if (!examenSnapshot.exists) {
            return null;
        }

        const datosExamen = examenSnapshot.data();
        const huboCambio = Object.entries(actualizaciones).some(
            ([ruta, valor]) => !isDeepStrictEqual(
                obtenerValorConfiguracion(datosExamen, ruta),
                valor
            )
        );

        if (huboCambio) {
            transaction.update(examenRef, {
                ...actualizaciones,
                estado: "borrador"
            });
        }

        return {
            estado: huboCambio
                ? "borrador"
                : (datosExamen.estado || "borrador"),
            cambioConfiguracion: huboCambio
        };
    });
}

router.get("/campos-estudio", verificarDocente, async (req, res) => {
    try {
        const snapshot = await db.collection("campos_estudio").get();

        const campos = snapshot.docs.map((documento) => ({
            id: documento.id,
            nombre: documento.data().nombre
        })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

        return res.status(200).json({ campos });
    } catch (error) {
        console.error("Error al consultar los campos de estudio:", error.message);

        return res.status(500).json({
            error: "No se pudieron consultar los campos de estudio."
        });
    }
});

router.get("/campos-estudio/:campoEstudioId/examenes", verificarDocente, async (req, res) => {
    const campoEstudioId = req.params.campoEstudioId;

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const snapshot = await campoRef.collection("examenes").get();

        const examenes = snapshot.docs.map((documento) => {
            const datos = documento.data();

            return {
                id: documento.id,
                nombre: datos.nombre,
                estado: datos.estado
            };
        }).sort((a, b) =>
            String(a.nombre || "").localeCompare(String(b.nombre || ""), "es")
        );

        return res.status(200).json({ examenes });
    } catch (error) {
        console.error("Error al consultar los examenes del campo de estudio:", error.message);

        return res.status(500).json({
            error: "No se pudieron consultar los examenes."
        });
    }
});
router.post("/campos-estudio", verificarDocente, async (req, res) => {
    const { nombre } = req.body || {};

    if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({
            error: "El nombre del campo de estudio es obligatorio."
        });
    }

    try {
        const campoRef = db.collection("campos_estudio").doc();

        await campoRef.create({
            nombre: nombre.trim(),
            creadoPor: req.usuario.uid,
            fechaCreacion: FieldValue.serverTimestamp()
        });

        return res.status(201).json({
            estado: "creado",
            mensaje: "El campo de estudio se creó correctamente.",
            campoEstudioId: campoRef.id,
            nombre: nombre.trim()
        });
    } catch (error) {
        console.error("Error al crear el campo de estudio:", error.message);

        return res.status(500).json({
            error: "No se pudo crear el campo de estudio."
        });
    }
});

router.post("/", verificarDocente, async (req, res) => {
    const {
        nombre,
        descripcion = "",
        campoEstudioId,
        preguntas,
        contenidoPreguntasOriginal = ""
    } = req.body || {};

    if (typeof campoEstudioId !== "string" || !campoEstudioId.trim()) {
        return res.status(400).json({
            error: "Debes seleccionar un campo de estudio."
        });
    }

    if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({
            error: "El nombre del examen es obligatorio."
        });
    }

    if (typeof descripcion !== "string") {
        return res.status(400).json({
            error: "La descripciÃ³n del examen no es vÃ¡lida."
        });
    }

    if (!Array.isArray(preguntas) || preguntas.length === 0) {
        return res.status(400).json({
            error: "El examen debe contener al menos una pregunta."
        });
    }

    const preguntasValidas = preguntas.every((item) =>
        item &&
        Number.isInteger(item.numeroOriginal) &&
        item.numeroOriginal > 0 &&
        typeof item.tipo === "string" &&
        item.tipo.trim() !== "" &&
        item.pregunta &&
        typeof item.pregunta === "object" &&
        !Array.isArray(item.pregunta)
    );

    if (!preguntasValidas) {
        return res.status(400).json({
            error: "Una o mÃ¡s preguntas tienen una estructura invÃ¡lida."
        });
    }

    let examenRef = null;
    let referenciasPreguntas = [];

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId.trim());
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(400).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        examenRef = campoRef.collection("examenes").doc();

        referenciasPreguntas = preguntas.map(() =>
            examenRef.collection("preguntas").doc()
        );

        await examenRef.create({
            nombre: nombre.trim(),
            descripcion: descripcion.trim(),
            contenidoPreguntasOriginal: typeof contenidoPreguntasOriginal === "string"
                ? contenidoPreguntasOriginal
                : "",
            campoEstudioId: campoRef.id,
            estado: "borrador",
            creadoPor: req.usuario.uid,
            fechaCreacion: FieldValue.serverTimestamp()
        });

        for (let inicio = 0; inicio < preguntas.length; inicio += 450) {
            const lote = db.batch();
            const fin = Math.min(inicio + 450, preguntas.length);

            for (let i = inicio; i < fin; i++) {
                const item = preguntas[i];

                lote.create(referenciasPreguntas[i], {
                    numeroOriginal: item.numeroOriginal,
                    tipo: item.tipo,
                    pregunta: item.pregunta,
                    estado: "activa"
                });
            }

            await lote.commit();
        }

        return res.status(201).json({
            estado: "creado",
            mensaje: "El examen y sus preguntas se guardaron correctamente.",
            examenId: examenRef.id,
            campoEstudioId: campoRef.id,
            totalPreguntas: preguntas.length
        });
    } catch (error) {
        console.error("Error al guardar el examen:", error.message);

        if (examenRef) {
            try {
                for (let inicio = 0; inicio < referenciasPreguntas.length; inicio += 450) {
                    const loteLimpieza = db.batch();
                    const fin = Math.min(inicio + 450, referenciasPreguntas.length);

                    for (let i = inicio; i < fin; i++) {
                        loteLimpieza.delete(referenciasPreguntas[i]);
                    }

                    await loteLimpieza.commit();
                }

                await examenRef.delete();
            } catch (errorLimpieza) {
                console.error("Error al revertir el guardado:", errorLimpieza.message);
            }
        }

        return res.status(500).json({
            error: "No se pudo guardar el examen. No se confirmÃ³ la operaciÃ³n."
        });
    }
});



router.patch("/campos-estudio/:campoEstudioId/examenes/:examenId", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;
    const {
        nombre,
        descripcion = "",
        campoEstudioOrigenId,
        preguntas,
        contenidoPreguntasOriginal = ""
    } = req.body || {};

    if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({
            error: "El nombre del examen es obligatorio."
        });
    }

    if (typeof descripcion !== "string") {
        return res.status(400).json({
            error: "La descripción del examen no es válida."
        });
    }

    if (
        campoEstudioOrigenId !== undefined &&
        campoEstudioOrigenId !== campoEstudioId
    ) {
        return res.status(400).json({
            error: "No se puede cambiar el examen de campo de estudio durante su edición."
        });
    }

    if (!Array.isArray(preguntas) || preguntas.length === 0) {
        return res.status(400).json({
            error: "El examen debe contener al menos una pregunta."
        });
    }

    const preguntasValidas = preguntas.every((item) =>
        item &&
        Number.isInteger(item.numeroOriginal) &&
        item.numeroOriginal > 0 &&
        typeof item.tipo === "string" &&
        item.tipo.trim() !== "" &&
        item.pregunta &&
        typeof item.pregunta === "object" &&
        !Array.isArray(item.pregunta) &&
        (item.id === undefined || (
            typeof item.id === "string" &&
            item.id.trim() !== "" &&
            item.id === item.id.trim() &&
            !item.id.includes("/")
        ))
    );

    if (!preguntasValidas) {
        return res.status(400).json({
            error: "Una o más preguntas tienen una estructura o identificador inválido."
        });
    }

    const idsRecibidos = preguntas
        .filter(item => item.id !== undefined)
        .map(item => item.id);

    if (new Set(idsRecibidos).size !== idsRecibidos.length) {
        return res.status(400).json({
            error: "La lista contiene identificadores de preguntas repetidos."
        });
    }

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const examenRef = campoRef.collection("examenes").doc(examenId);
        const coleccionPreguntas = examenRef.collection("preguntas");

        const referenciasNuevas = preguntas.map(item =>
            item.id ? coleccionPreguntas.doc(item.id) : coleccionPreguntas.doc()
        );

        const resultado = await db.runTransaction(async (transaction) => {
            const campoSnapshot = await transaction.get(campoRef);

            if (!campoSnapshot.exists) {
                return { noEncontrado: "campo" };
            }

            const examenSnapshot = await transaction.get(examenRef);

            if (!examenSnapshot.exists) {
                return { noEncontrado: "examen" };
            }

            const preguntasSnapshot = await transaction.get(
                coleccionPreguntas.where("estado", "==", "activa")
            );

            const preguntasExistentes = new Map(
                preguntasSnapshot.docs.map(documento => [documento.id, documento])
            );

            if (idsRecibidos.some(id => !preguntasExistentes.has(id))) {
                return { identificadorInvalido: true };
            }

            const datosExamen = examenSnapshot.data();
            const contenidoFinal = typeof contenidoPreguntasOriginal === "string"
                ? contenidoPreguntasOriginal
                : "";
            const idsConservados = new Set(idsRecibidos);
            const preguntasGuardadas = preguntas.map((item, indice) => ({
                id: referenciasNuevas[indice].id,
                numeroOriginal: item.numeroOriginal,
                tipo: item.tipo,
                pregunta: item.pregunta
            }));

            const preguntasConCambios = preguntasGuardadas
                .map((item, indice) => ({ item, indice }))
                .filter(({ item }) => {
                    const documento = preguntasExistentes.get(item.id);

                    if (!documento) {
                        return true;
                    }

                    const datosActuales = documento.data();

                    return (
                        datosActuales.numeroOriginal !== item.numeroOriginal ||
                        datosActuales.tipo !== item.tipo ||
                        !isDeepStrictEqual(datosActuales.pregunta, item.pregunta)
                    );
                });

            const preguntasEliminadas = [...preguntasExistentes.values()]
                .filter(documento => !idsConservados.has(documento.id));

            const preguntasCambiaron =
                preguntasConCambios.length > 0 ||
                preguntasEliminadas.length > 0;

            const huboCambio =
                (datosExamen.nombre || "") !== nombre.trim() ||
                (datosExamen.descripcion || "") !== descripcion.trim() ||
                (datosExamen.contenidoPreguntasOriginal || "") !== contenidoFinal ||
                preguntasCambiaron;

            if (huboCambio) {
                if (preguntasEliminadas.length + preguntasConCambios.length + 1 > 500) {
                    return { limiteTransaccion: true };
                }

                for (const documento of preguntasEliminadas) {
                    transaction.update(documento.ref, { estado: "inactiva" });
                }

                preguntasConCambios.forEach(({ item, indice }) => {
                    const datosPregunta = {
                        numeroOriginal: item.numeroOriginal,
                        tipo: item.tipo,
                        pregunta: item.pregunta,
                        estado: "activa"
                    };

                    if (preguntas[indice].id) {
                        transaction.update(referenciasNuevas[indice], datosPregunta);
                    } else {
                        transaction.create(referenciasNuevas[indice], datosPregunta);
                    }
                });

                transaction.update(examenRef, {
                    nombre: nombre.trim(),
                    descripcion: descripcion.trim(),
                    contenidoPreguntasOriginal: contenidoFinal,
                    estado: "borrador"
                });
            }

            return {
                cambioExamen: huboCambio,
                estado: huboCambio
                    ? "borrador"
                    : (datosExamen.estado || "borrador"),
                preguntas: preguntasGuardadas
            };
        });

        if (resultado.noEncontrado === "campo") {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        if (resultado.noEncontrado === "examen") {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        if (resultado.identificadorInvalido) {
            return res.status(400).json({
                error: "Una pregunta enviada ya no existe o no está activa en este examen. Recarga el examen antes de actualizarlo."
            });
        }

        if (resultado.limiteTransaccion) {
            return res.status(400).json({
                error: "El examen supera el límite de preguntas que pueden actualizarse en una sola operación segura."
            });
        }

        return res.status(200).json({
            estado: resultado.estado,
            cambioExamen: resultado.cambioExamen,
            mensaje: resultado.cambioExamen
                ? "El examen y sus preguntas se actualizaron correctamente. El examen quedó en estado borrador."
                : "No se detectaron cambios en el examen.",
            totalPreguntas: resultado.preguntas.length,
            preguntas: resultado.preguntas
        });
    } catch (error) {
        console.error("Error al actualizar el examen y sus preguntas:", error.message);

        return res.status(500).json({
            error: "No se pudo actualizar el examen. No se confirmó la operación."
        });
    }
});

router.get("/campos-estudio/:campoEstudioId/examenes/:examenId/preguntas", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        const snapshot = await examenRef.collection("preguntas")
            .where("estado", "==", "activa")
            .get();

        const preguntas = snapshot.docs.map((documento) => {
            const datos = documento.data();

            return {
                id: documento.id,
                numeroOriginal: datos.numeroOriginal,
                tipo: datos.tipo,
                pregunta: datos.pregunta
            };
        }).sort((a, b) => a.numeroOriginal - b.numeroOriginal);

        const datosExamen = examenSnapshot.data();

        return res.status(200).json({
            nombre: datosExamen.nombre || "",
            descripcion: datosExamen.descripcion || "",
            contenidoPreguntasOriginal: typeof datosExamen.contenidoPreguntasOriginal === "string"
                ? datosExamen.contenidoPreguntasOriginal
                : "",
            estado: datosExamen.estado || "borrador",
            totalPreguntas: preguntas.length,
            preguntas
        });
    } catch (error) {
        console.error("Error al consultar las preguntas del examen:", error.message);

        return res.status(500).json({
            error: "No se pudieron consultar las preguntas del examen."
        });
    }
});
router.get("/campos-estudio/:campoEstudioId/examenes/:examenId/bateria-preguntas/resumen", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        const snapshot = await examenRef.collection("preguntas")
            .where("estado", "==", "activa")
            .get();

        const distribucionPorTipo = {
            "seleccion-unica": 0,
            "seleccion-simple-inversa": 0,
            "seleccion-multiple": 0,
            "verdadero-falso": 0,
            "respuesta-corta": 0,
            "desarrollo": 0,
            "completacion-opciones": 0,
            "completacion-escritura": 0
        };

        let tiposNoReconocidos = 0;

        snapshot.docs.forEach((documento) => {
            const datos = documento.data();
            const tipo = String(datos.tipo || "")
                .trim()
                .toLowerCase()
                .replace(/_/g, "-");

            if (Object.prototype.hasOwnProperty.call(distribucionPorTipo, tipo)) {
                distribucionPorTipo[tipo]++;
            } else {
                tiposNoReconocidos++;
            }
        });

        return res.status(200).json({
            totalPreguntas: snapshot.size,
            distribucionPorTipo,
            tiposNoReconocidos
        });
    } catch (error) {
        console.error("Error al consultar el resumen de la bateria de preguntas:", error.message);

        return res.status(500).json({
            error: "No se pudo consultar el resumen de la bateria de preguntas."
        });
    }
});
router.get("/campos-estudio/:campoEstudioId/examenes/:examenId/configuracion", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        const datosExamen = examenSnapshot.data();
        const configuracion = datosExamen.configuracion;

        if (!configuracion) {
            return res.status(200).json({
                estado: datosExamen.estado ?? "borrador",
                configuracion: null
            });
        }

        return res.status(200).json({
            estado: datosExamen.estado ?? "borrador",
            configuracion: {
                intentosPermitidos: configuracion.intentosPermitidos ?? null,
                duracionMinutos: configuracion.duracionMinutos ?? null,
                aleatorizarPreguntas: configuracion.aleatorizarPreguntas ?? false,
                aleatorizarRespuestas: configuracion.aleatorizarRespuestas ?? false,
                puntuacion: configuracion.puntuacion ?? null,
                seleccionPreguntas: configuracion.seleccionPreguntas ?? null,
            }
        });
    } catch (error) {
        console.error("Error al consultar la disponibilidad del examen:", error.message);

        return res.status(500).json({
            error: "No se pudo consultar la disponibilidad del examen."
        });
    }
});
router.patch("/campos-estudio/:campoEstudioId/examenes/:examenId/configuracion", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;
    const { duracionMinutos } = req.body || {};

    if (!Number.isInteger(duracionMinutos) || duracionMinutos < 1) {
        return res.status(400).json({
            error: "La duraciÃ³n debe ser un entero positivo en minutos."
        });
    }


    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        const resultadoGuardado = await actualizarConfiguracionExamen(
            examenRef,
            { "configuracion.duracionMinutos": duracionMinutos }
        );

        if (!resultadoGuardado) {
            return res.status(404).json({
                error: "El examen seleccionado ya no existe."
            });
        }

        return res.status(200).json({
            ...resultadoGuardado,
            mensaje: "La duración del examen se guardó correctamente."
        });
    } catch (error) {
        console.error("Error al guardar la disponibilidad del examen:", error.message);

        return res.status(500).json({
            error: "No se pudo guardar la disponibilidad del examen."
        });
    }
});

router.patch("/campos-estudio/:campoEstudioId/examenes/:examenId/configuracion/aleatorizacion", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;
    const {
        aleatorizarPreguntas,
        aleatorizarRespuestas
    } = req.body || {};

    if (
        typeof aleatorizarPreguntas !== "boolean" ||
        typeof aleatorizarRespuestas !== "boolean"
    ) {
        return res.status(400).json({
            error: "Las opciones de aleatorizaciÃ³n deben ser valores booleanos."
        });
    }

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        const resultadoGuardado = await actualizarConfiguracionExamen(
            examenRef,
            {
                "configuracion.aleatorizarPreguntas": aleatorizarPreguntas,
                "configuracion.aleatorizarRespuestas": aleatorizarRespuestas
            }
        );

        if (!resultadoGuardado) {
            return res.status(404).json({
                error: "El examen seleccionado ya no existe."
            });
        }

        return res.status(200).json({
            ...resultadoGuardado,
            mensaje: "Las opciones de aleatorización se guardaron correctamente."
        });
    } catch (error) {
        console.error("Error al guardar la aleatorizaciÃ³n del examen:", error.message);

        return res.status(500).json({
            error: "No se pudieron guardar las opciones de aleatorizaciÃ³n."
        });
    }
});

router.patch("/campos-estudio/:campoEstudioId/examenes/:examenId/configuracion/puntuacion", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;
    const {
        puntuacionMaxima,
        modalidad,
        valorUniforme,
        valoresIndividuales
    } = req.body || {};

    if (
        typeof puntuacionMaxima !== "number" ||
        !Number.isFinite(puntuacionMaxima) ||
        puntuacionMaxima <= 0
    ) {
        return res.status(400).json({
            error: "La puntuacion maxima debe ser un numero positivo."
        });
    }

    if (!["uniforme", "individual"].includes(modalidad)) {
        return res.status(400).json({
            error: "La modalidad de puntuacion no es valida."
        });
    }

    let puntuacion;

    if (modalidad === "uniforme") {
        if (
            typeof valorUniforme !== "number" ||
            !Number.isFinite(valorUniforme) ||
            valorUniforme <= 0
        ) {
            return res.status(400).json({
                error: "El valor uniforme debe ser un numero positivo."
            });
        }

        puntuacion = {
            puntuacionMaxima,
            modalidad,
            valorUniforme,
            valoresIndividuales: {}
        };
    } else {
        if (
            valoresIndividuales === null ||
            typeof valoresIndividuales !== "object" ||
            Array.isArray(valoresIndividuales)
        ) {
            return res.status(400).json({
                error: "Debes proporcionar los valores individuales de las preguntas."
            });
        }

        for (const valor of Object.values(valoresIndividuales)) {
            if (
                typeof valor !== "number" ||
                !Number.isFinite(valor) ||
                valor <= 0
            ) {
                return res.status(400).json({
                    error: "Todos los valores individuales deben ser numeros positivos."
                });
            }
        }

        puntuacion = {
            puntuacionMaxima,
            modalidad,
            valorUniforme: null,
            valoresIndividuales
        };
    }

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        if (modalidad === "individual") {
            const preguntasSnapshot = await examenRef
                .collection("preguntas")
                .where("estado", "==", "activa")
                .get();

            if (preguntasSnapshot.empty) {
                return res.status(400).json({
                    error: "No hay preguntas activas para asignar puntuaciones."
                });
            }

            const idsPreguntasActivas = new Set(
                preguntasSnapshot.docs.map(documento => documento.id)
            );

            const idsConfigurados = Object.keys(valoresIndividuales);

            if (
                idsConfigurados.length !== idsPreguntasActivas.size ||
                idsConfigurados.some(id => !idsPreguntasActivas.has(id))
            ) {
                return res.status(400).json({
                    error: "Debes asignar una puntuacion a todas las preguntas activas del banco, sin incluir preguntas adicionales."
                });
            }
        }

        const resultadoGuardado = await actualizarConfiguracionExamen(
            examenRef,
            { "configuracion.puntuacion": puntuacion }
        );

        if (!resultadoGuardado) {
            return res.status(404).json({
                error: "El examen seleccionado ya no existe."
            });
        }

        return res.status(200).json({
            ...resultadoGuardado,
            mensaje: "La puntuación del examen se guardó correctamente.",
            puntuacion
        });
    } catch (error) {
        console.error("Error al guardar la puntuacion del examen:", error.message);

        return res.status(500).json({
            error: "No se pudo guardar la puntuacion del examen."
        });
    }
});
router.patch("/campos-estudio/:campoEstudioId/examenes/:examenId/configuracion/seleccion-preguntas", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;

    const {
        cantidadTotal,
        modalidad,
        preguntasSeleccionadas,
        modalidadCombinada,
        preguntasObligatorias
    } = req.body || {};

    if (!Number.isInteger(cantidadTotal) || cantidadTotal <= 0) {
        return res.status(400).json({
            error: "La cantidad total de preguntas debe ser un entero positivo."
        });
    }

    if (!["aleatoria-fija", "aleatoria-estudiante", "manual", "combinada"].includes(modalidad)) {
        return res.status(400).json({
            error: "La modalidad de seleccion de preguntas no es valida."
        });
    }

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const campoSnapshot = await campoRef.get();

        if (!campoSnapshot.exists) {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        const examenRef = campoRef.collection("examenes").doc(examenId);
        const examenSnapshot = await examenRef.get();

        if (!examenSnapshot.exists) {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        const preguntasSnapshot = await examenRef
            .collection("preguntas")
            .where("estado", "==", "activa")
            .get();

        const idsActivos = new Set(
            preguntasSnapshot.docs.map(documento => documento.id)
        );

        if (cantidadTotal > idsActivos.size) {
            return res.status(400).json({
                error: "La cantidad solicitada supera el numero de preguntas activas disponibles."
            });
        }

        const configuracionActual = examenSnapshot.data().configuracion || {};
        const seleccionAnterior = configuracionActual.seleccionPreguntas || {};

        const mezclar = (elementos) => {
            const resultado = [...elementos];

            for (let i = resultado.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [resultado[i], resultado[j]] = [resultado[j], resultado[i]];
            }

            return resultado;
        };

        const listaValida = (lista, cantidad) => (
            Array.isArray(lista) &&
            lista.length === cantidad &&
            new Set(lista).size === lista.length &&
            lista.every(id =>
                typeof id === "string" &&
                id.trim().length > 0 &&
                id === id.trim() &&
                idsActivos.has(id)
            )
        );

        const listasIguales = (a, b) => (
            Array.isArray(a) &&
            Array.isArray(b) &&
            a.length === b.length &&
            a.every(id => b.includes(id))
        );

        let seleccionPreguntas;

        if (modalidad === "aleatoria-fija") {
            const seleccionAnteriorValida =
                seleccionAnterior.modalidad === modalidad &&
                seleccionAnterior.cantidadTotal === cantidadTotal &&
                listaValida(seleccionAnterior.preguntasSeleccionadas, cantidadTotal);

            const seleccion = seleccionAnteriorValida
                ? seleccionAnterior.preguntasSeleccionadas
                : mezclar([...idsActivos]).slice(0, cantidadTotal);

            seleccionPreguntas = {
                cantidadTotal,
                modalidad,
                preguntasSeleccionadas: seleccion
            };

        } else if (modalidad === "aleatoria-estudiante") {
            seleccionPreguntas = {
                cantidadTotal,
                modalidad
            };

        } else if (modalidad === "manual") {
            if (!listaValida(preguntasSeleccionadas, cantidadTotal)) {
                return res.status(400).json({
                    error: "Debes seleccionar exactamente la cantidad indicada de preguntas activas, sin repetirlas."
                });
            }

            seleccionPreguntas = {
                cantidadTotal,
                modalidad,
                preguntasSeleccionadas
            };

        } else {
            if (!["fija", "por-estudiante"].includes(modalidadCombinada)) {
                return res.status(400).json({
                    error: "La modalidad combinada no es valida."
                });
            }

            if (
                !Array.isArray(preguntasObligatorias) ||
                preguntasObligatorias.length === 0 ||
                preguntasObligatorias.length >= cantidadTotal ||
                !preguntasObligatorias.every(id =>
                    typeof id === "string" &&
                    id.trim().length > 0 &&
                    id === id.trim() &&
                    idsActivos.has(id)
                ) ||
                new Set(preguntasObligatorias).size !== preguntasObligatorias.length
            ) {
                return res.status(400).json({
                    error: "Debes seleccionar preguntas obligatorias validas, sin repetirlas, y dejar al menos una pregunta para el complemento."
                });
            }

            if (modalidadCombinada === "por-estudiante") {
                seleccionPreguntas = {
                    cantidadTotal,
                    modalidad,
                    modalidadCombinada,
                    preguntasObligatorias
                };

            } else {
                const cantidadComplementarias = cantidadTotal - preguntasObligatorias.length;

                const complementoAnteriorValido =
                    seleccionAnterior.modalidad === "combinada" &&
                    seleccionAnterior.modalidadCombinada === "fija" &&
                    seleccionAnterior.cantidadTotal === cantidadTotal &&
                    listasIguales(
                        seleccionAnterior.preguntasObligatorias,
                        preguntasObligatorias
                    ) &&
                    listaValida(
                        seleccionAnterior.preguntasComplementarias,
                        cantidadComplementarias
                    ) &&
                    seleccionAnterior.preguntasComplementarias.every(
                        id => !preguntasObligatorias.includes(id)
                    );

                const preguntasComplementarias = complementoAnteriorValido
                    ? seleccionAnterior.preguntasComplementarias
                    : mezclar(
                        [...idsActivos].filter(id => !preguntasObligatorias.includes(id))
                    ).slice(0, cantidadComplementarias);

                seleccionPreguntas = {
                    cantidadTotal,
                    modalidad,
                    modalidadCombinada,
                    preguntasObligatorias,
                    preguntasComplementarias
                };
            }
        }

        const resultadoGuardado = await actualizarConfiguracionExamen(
            examenRef,
            { "configuracion.seleccionPreguntas": seleccionPreguntas }
        );

        if (!resultadoGuardado) {
            return res.status(404).json({
                error: "El examen seleccionado ya no existe."
            });
        }

        return res.status(200).json({
            ...resultadoGuardado,
            mensaje: "La selección de preguntas se guardó correctamente.",
            seleccionPreguntas
        });

    } catch (error) {
        console.error("Error al guardar la seleccion de preguntas:", error.message);

        return res.status(500).json({
            error: "No se pudo guardar la seleccion de preguntas."
        });
    }
});


router.patch("/campos-estudio/:campoEstudioId/examenes/:examenId/estado", verificarDocente, async (req, res) => {
    const { campoEstudioId, examenId } = req.params;
    const { estado } = req.body || {};
    const cambiosPendientes = Array.isArray(req.body?.cambiosPendientes)
        ? req.body.cambiosPendientes.filter(
            cambio => typeof cambio === "string" && cambio.trim().length > 0
        )
        : [];

    if (!["borrador", "publicado"].includes(estado)) {
        return res.status(400).json({
            error: "El estado debe ser borrador o publicado."
        });
    }

    if (estado === "publicado" && cambiosPendientes.length > 0) {
        return res.status(409).json({
            error: "No se puede publicar el examen porque hay parámetros sin guardar.",
            cambiosPendientes
        });
    }

    try {
        const campoRef = db.collection("campos_estudio").doc(campoEstudioId);
        const examenRef = campoRef.collection("examenes").doc(examenId);

        const resultado = await db.runTransaction(async (transaction) => {
            const campoSnapshot = await transaction.get(campoRef);

            if (!campoSnapshot.exists) {
                return { noEncontrado: "campo" };
            }

            const examenSnapshot = await transaction.get(examenRef);

            if (!examenSnapshot.exists) {
                return { noEncontrado: "examen" };
            }

            if (estado === "borrador") {
                transaction.update(examenRef, { estado: "borrador" });
                return { estado: "borrador" };
            }

            const preguntasSnapshot = await transaction.get(
                examenRef.collection("preguntas").where("estado", "==", "activa")
            );

            const preguntasActivas = preguntasSnapshot.docs.map(documento => ({
                id: documento.id
            }));

            const validacion = validarConfiguracionPublicacion(
                examenSnapshot.data(),
                preguntasActivas
            );

            if (!validacion.valido) {
                return {
                    noPublicado: true,
                    errores: validacion.errores
                };
            }

            transaction.update(examenRef, { estado: "publicado" });
            return { estado: "publicado" };
        });

        if (resultado.noEncontrado === "campo") {
            return res.status(404).json({
                error: "El campo de estudio seleccionado no existe."
            });
        }

        if (resultado.noEncontrado === "examen") {
            return res.status(404).json({
                error: "El examen seleccionado no existe en este campo de estudio."
            });
        }

        if (resultado.noPublicado) {
            return res.status(400).json({
                error: "El examen no puede publicarse porque su configuración está incompleta o contiene errores.",
                errores: resultado.errores
            });
        }

        return res.status(200).json({
            estado: resultado.estado,
            mensaje: resultado.estado === "publicado"
                ? "El examen se publicó correctamente."
                : "El examen volvió a estado borrador."
        });

    } catch (error) {
        console.error("Error al actualizar el estado del examen:", error.message);

        return res.status(500).json({
            error: "No se pudo actualizar el estado del examen."
        });
    }
});

module.exports = router;