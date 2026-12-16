"use strict";

const { getFirestore } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");

const db = getFirestore(app);

const {
    convertirFecha,
    numeroValido,
    tieneCorreccionPendiente,
    claveExamen,
    prepararPreguntas
} = require("./motor-datos-calificaciones");

async function construirResultadosCalificaciones(
    ciclosSnapshot,
    examenesPorClave
) {
    const ciclosPorExamen = new Map();

    for (const cicloDoc of ciclosSnapshot.docs) {
        const ciclo = cicloDoc.data();

        if (!ciclo.campoEstudioId || !ciclo.examenId) {
            continue;
        }

        const clave = claveExamen(
            ciclo.campoEstudioId,
            ciclo.examenId
        );

        if (!ciclosPorExamen.has(clave)) {
            ciclosPorExamen.set(clave, []);
        }

        ciclosPorExamen.get(clave).push({
            id: cicloDoc.id,
            referencia: cicloDoc.ref,
            datos: ciclo
        });

        if (!examenesPorClave.has(clave)) {
            examenesPorClave.set(clave, {
                campoEstudioId: ciclo.campoEstudioId,
                examenId: ciclo.examenId,
                nombreCampoEstudio:
                    ciclo.nombreCampoEstudioSnapshot || "",
                nombreExamen:
                    ciclo.nombreExamenSnapshot || "",
                maximoIntentos: ciclo.intentosPermitidos ?? null,
                fechaHoraInicio: null,
                fechaHoraFin: convertirFecha(ciclo.fechaCaducidad)
            });
        }
    }

    const examenes = [];

    for (const [clave, examen] of examenesPorClave) {
        const ciclos = ciclosPorExamen.get(clave) || [];

        ciclos.sort((a, b) => {
            const numeroA = Number.isInteger(a.datos.numeroCiclo)
                ? a.datos.numeroCiclo
                : 0;
            const numeroB = Number.isInteger(b.datos.numeroCiclo)
                ? b.datos.numeroCiclo
                : 0;

            return numeroA - numeroB;
        });

        const cicloMasReciente = ciclos.length
            ? ciclos[ciclos.length - 1]
            : null;

        const intentos = [];

        for (const cicloItem of ciclos) {
            const intentosSnapshot = await cicloItem.referencia
                .collection("intentos")
                .get();

            for (const intentoDoc of intentosSnapshot.docs) {
                const intento = intentoDoc.data();

                if (![
                    "entregado",
                    "vencido",
                    "perdido_conexion",
                    "abandonado",
                    "salida_pantalla"
                ].includes(intento.estado)) {
                    continue;
                }

                const calificacionSnapshot = await intentoDoc.ref
                    .collection("calificacion")
                    .doc("resultado")
                    .get();

                if (!calificacionSnapshot.exists) continue;

                const calificacion = calificacionSnapshot.data();
                const resumen = calificacion.resumen || {};

                const correccionPendiente =
                    tieneCorreccionPendiente(resumen);

                const puntaje = numeroValido(
                    resumen.puntuacionObtenidaProvisional
                );

                const puntuacionMaxima = numeroValido(
                    resumen.puntuacionMaxima
                );

                if (
                    puntuacionMaxima === null ||
                    puntuacionMaxima <= 0 ||
                    (!correccionPendiente && puntaje === null)
                ) {
                    continue;
                }

                intentos.push({
                    id: intentoDoc.id,
                    cicloId: cicloItem.id,
                    numeroCiclo:
                        cicloItem.datos.numeroCiclo ?? 0,
                    numeroIntento:
                        intento.numeroIntento ?? 0,
                    estado: intento.estado,
                    puntaje: correccionPendiente ? null : puntaje,
                    puntuacionMaxima,
                    tieneCorreccionPendiente: correccionPendiente,
                    estadoCorreccion: correccionPendiente
                        ? "pendiente"
                        : "completada",
                    publicada: true,
                    estadoPublicacion: "publicada",
                    preguntas: prepararPreguntas(calificacion)
                });
            }
        }

        intentos.sort((a, b) =>
            (a.numeroCiclo - b.numeroCiclo) ||
            (a.numeroIntento - b.numeroIntento)
        );

        const mejorIntento = intentos
            .filter(intento => !intento.tieneCorreccionPendiente)
            .reduce(
                (mejor, actual) => {
                    if (!mejor || actual.puntaje > mejor.puntaje) {
                        return actual;
                    }
                    return mejor;
                },
                null
            );

        const maximoIntentos = cicloMasReciente
            ? cicloMasReciente.datos.intentosPermitidos ?? null
            : examen.maximoIntentos;

        const intentosConsumidos = cicloMasReciente
            ? cicloMasReciente.datos.intentosConsumidos ??
                intentos.filter(
                    intento =>
                        intento.cicloId === cicloMasReciente.id
                ).length
            : 0;

        examenes.push({
            cicloId: cicloMasReciente
                ? cicloMasReciente.id
                : null,
            campoEstudioId: examen.campoEstudioId,
            examenId: examen.examenId,
            nombreCampoEstudio: examen.nombreCampoEstudio,
            nombreExamen: examen.nombreExamen,
            maximoIntentos,
            intentosConsumidos,
            mejorPuntaje: mejorIntento
                ? mejorIntento.puntaje
                : null,
            mejorPuntuacionMaxima: mejorIntento
                ? mejorIntento.puntuacionMaxima
                : null,
            mejorIntentoId: mejorIntento
                ? mejorIntento.id
                : null,
            intentos
        });
    }

    examenes.sort((a, b) =>
        a.nombreExamen.localeCompare(b.nombreExamen, "es")
    );

    const maxIntentosColumnas = examenes.reduce(
        (maximo, examen) =>
            Math.max(maximo, examen.intentos.length),
        0
    );

    return {
        examenes,
        maxIntentosColumnas
    };
}

module.exports = {
    construirResultadosCalificaciones
};