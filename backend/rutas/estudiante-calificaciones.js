"use strict";

const express = require("express");
const { getFirestore } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarEstudiante = require("../middleware/verificar-estudiante");

const router = express.Router();
const db = getFirestore(app);

const { obtenerExamenesAsignados } = require("../utils/motor-asignaciones-estudiante");
const { construirResultadosCalificaciones } = require("../utils/motor-resultados-calificaciones");

router.get("/", verificarEstudiante, async (req, res) => {
    try {
        const estudianteUid = req.usuario.uid;
        const ahora = Date.now();

        const [ciclosSnapshot, examenesPorClave] = await Promise.all([
            db.collection("ciclos_examen_estudiantes")
                .where("estudianteUid", "==", estudianteUid)
                .get(),
            obtenerExamenesAsignados(estudianteUid, ahora)
        ]);
        const { examenes, maxIntentosColumnas } =
            await construirResultadosCalificaciones(
                ciclosSnapshot,
                examenesPorClave
            );
        return res.status(200).json({
            examenes,
            maxIntentosColumnas
        });
    } catch (error) {
        console.error(
            "Error al consultar calificaciones del estudiante:",
            error
        );

        return res.status(500).json({
            error: "No se pudieron consultar tus calificaciones."
        });
    }
});

module.exports = router;