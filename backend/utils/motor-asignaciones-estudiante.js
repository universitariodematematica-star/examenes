"use strict";

const { getFirestore } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");

const db = getFirestore(app);

const {
    combinarFechasAsignacion,
    claveExamen
} = require("./motor-datos-calificaciones");

async function obtenerExamenesAsignados(estudianteUid, ahora = Date.now()) {
    const consultaAsignaciones = db
        .collection("asignaciones_examenes")
        .where("estado", "==", "activa");

    const consultaMembresias = db
        .collectionGroup("integrantes")
        .where("uid", "==", estudianteUid);

    const consultaExclusiones = db
        .collectionGroup("exclusiones")
        .where("uid", "==", estudianteUid);

    const [
        asignacionesSnapshot,
        membresiasSnapshot,
        exclusionesSnapshot
    ] = await Promise.all([
        consultaAsignaciones.get(),
        consultaMembresias.get(),
        consultaExclusiones.get()
    ]);

    const referenciasGrupos = membresiasSnapshot.docs
        .map(membresia => membresia.ref.parent.parent)
        .filter(referencia =>
            referencia &&
            referencia.parent &&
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
        referenciasUnicas.map(referencia => referencia.get())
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

    const idsAsignacionesExcluidas = new Set(
        exclusionesSnapshot.docs
            .map(documento => documento.ref.parent.parent)
            .filter(referencia => referencia !== null)
            .map(referencia => referencia.id)
    );

    const asignacionesPorExamen = new Map();

    for (const documento of asignacionesSnapshot.docs) {
        const asignacion = documento.data();

        if (
            !asignacion.campoEstudioId ||
            !asignacion.examenId
        ) {
            continue;
        }

        let aplicable = false;

        if (asignacion.tipoDestinatario === "estudiante") {
            aplicable =
                asignacion.destinatarioId === estudianteUid;
        } else if (asignacion.tipoDestinatario === "grupo") {
            aplicable =
                gruposActivos.has(asignacion.destinatarioId) &&
                !idsAsignacionesExcluidas.has(documento.id);
        }

        if (!aplicable) continue;

        const clave = claveExamen(
            asignacion.campoEstudioId,
            asignacion.examenId
        );

        if (!asignacionesPorExamen.has(clave)) {
            asignacionesPorExamen.set(clave, []);
        }

        asignacionesPorExamen.get(clave).push({
            id: documento.id,
            datos: asignacion
        });
    }

    const examenesPorClave = new Map();

    for (const [clave, asignaciones] of asignacionesPorExamen) {
        const primera = asignaciones[0].datos;

        const referenciaCampo = db
            .collection("campos_estudio")
            .doc(primera.campoEstudioId);

        const referenciaExamen = referenciaCampo
            .collection("examenes")
            .doc(primera.examenId);

        const [campoSnapshot, examenSnapshot] = await Promise.all([
            referenciaCampo.get(),
            referenciaExamen.get()
        ]);

        if (
            !campoSnapshot.exists ||
            !examenSnapshot.exists
        ) {
            continue;
        }

        const datosCampo = campoSnapshot.data();
        const datosExamen = examenSnapshot.data();

        if (datosExamen.estado !== "publicado") {
            continue;
        }

        const configuracion = datosExamen.configuracion || {};

        const ventanasValidas = asignaciones
            .map(item => combinarFechasAsignacion(
                item.datos,
                configuracion
            ))
            .filter(ventana => ventana !== null);

        if (!ventanasValidas.length) {
            continue;
        }

        const fechaInicioEfectiva = new Date(Math.min(
            ...ventanasValidas.map(
                ventana => ventana.fechaInicio.getTime()
            )
        ));

        const fechaFinEfectiva = new Date(Math.max(
            ...ventanasValidas.map(
                ventana => ventana.fechaFin.getTime()
            )
        ));

        // No mostrar una asignación antes de su apertura efectiva.
        if (ahora < fechaInicioEfectiva.getTime()) {
            continue;
        }

        const maximosIntentos = asignaciones
            .map(item =>
                item.datos.intentosPermitidos ??
                configuracion.intentosPermitidos
            )
            .filter(valor =>
                Number.isInteger(valor) && valor > 0
            );

        examenesPorClave.set(clave, {
            campoEstudioId: primera.campoEstudioId,
            examenId: primera.examenId,
            nombreCampoEstudio:
                datosCampo.nombre ||
                primera.nombreCampoEstudio ||
                "",
            nombreExamen:
                datosExamen.nombre ||
                primera.nombreExamen ||
                "",
            maximoIntentos: maximosIntentos.length
                ? Math.max(...maximosIntentos)
                : null,
            fechaHoraInicio: fechaInicioEfectiva,
            fechaHoraFin: fechaFinEfectiva
        });
    }

    return examenesPorClave;
}

module.exports = {
    obtenerExamenesAsignados
};