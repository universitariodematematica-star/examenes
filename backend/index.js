require("dotenv").config();

const express = require("express");

const verificarDocente = require("./middleware/verificar-docente");
const docenteExamenesRouter = require("./rutas/docente-examenes");
const candidatosRouter = require("./rutas/candidatos");
const docenteCandidatosRouter = require("./rutas/docente-candidatos");
const docenteEstudiantesRouter = require("./rutas/docente-estudiantes");
const docenteEstudiantesMasivoRouter = require("./rutas/docente-estudiantes-masivo");
const docenteGruposRouter = require("./rutas/docente-grupos");
const docenteAsignacionesExamenesRouter = require("./rutas/docente-asignaciones-examenes");
const docenteCalificacionesRouter = require("./rutas/docente-calificaciones");
const docenteBorradoRouter = require("./rutas/docente-borrado");
const verificarEstudiante = require("./middleware/verificar-estudiante");
const estudianteExamenesRouter = require("./rutas/estudiante-examenes");
const estudianteCalificacionesRouter = require("./rutas/estudiante-calificaciones");
const estudianteCiclosExamenesRouter = require("./rutas/estudiante-ciclos-examenes");
const verificarAccesoExamen = require("./middleware/verificar-acceso-examen");

const app = express();
const PORT = process.env.PORT || 3000;

app.disable("x-powered-by");

const origenesPermitidos = [
    "http://localhost:5500",
    "https://universitariodematematica-star.github.io",
    "https://examenes-preproduccion.onrender.com"
];

app.use((req, res, next) => {
    const origen = req.headers.origin;

    if (origenesPermitidos.includes(origen)) {
        res.setHeader("Access-Control-Allow-Origin", origen);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
});

app.use(express.json({ limit: "10mb" }));
app.use("/api/docente/examenes", docenteExamenesRouter);
app.use("/api/publico/candidatos", candidatosRouter);
app.use("/api/docente/candidatos", docenteCandidatosRouter);
app.use("/api/docente/grupos", docenteGruposRouter);
app.use("/api/docente/asignaciones-examenes", docenteAsignacionesExamenesRouter);
app.use("/api/docente/calificaciones", docenteCalificacionesRouter);
app.use("/api/docente/borrado", docenteBorradoRouter);
app.use("/api/estudiante/examenes", estudianteExamenesRouter);
app.use("/api/estudiante/calificaciones", estudianteCalificacionesRouter);
app.use("/api/estudiante/ciclos", estudianteCiclosExamenesRouter);
app.use("/api/docente/estudiantes", docenteEstudiantesRouter);
app.use("/api/docente/estudiantes", docenteEstudiantesMasivoRouter);

app.get("/api/estado", (req, res) => {
    res.json({
        estado: "activo",
        servicio: "Constructor de Exámenes API"
    });
});

app.get("/api/docente/verificacion", verificarDocente, (req, res) => {
    res.json({
        estado: "autorizado",
        mensaje: "Acceso docente verificado.",
        uid: req.usuario.uid
    });
});

app.get("/api/estudiante/verificacion", verificarEstudiante, (req, res) => {
    res.json({
        estado: "autorizado",
        mensaje: "Acceso de estudiante verificado.",
        uid: req.usuario.uid,
        nombre: `${req.perfilEstudiante.nombre} ${req.perfilEstudiante.apellido}`
    });
});
app.get(
    "/api/estudiante/examenes/:examenId",
    verificarEstudiante,
    verificarAccesoExamen,
    (req, res) => {
        res.json({
            estado: "autorizado",
            mensaje: "El estudiante puede acceder a este examen.",
            examenId: req.examenAutorizado.id
        });
    }
);

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor iniciado en http://localhost:${PORT}`);
});
