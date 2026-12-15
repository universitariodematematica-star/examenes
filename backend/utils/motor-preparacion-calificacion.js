"use strict";

const { FieldValue } = require("firebase-admin/firestore");
const { prepararCalificacionIntento } = require("./calificacion-intento");

async function prepararCalificacionIntentoEnTransaccion(
    transaccion,
    referenciaCiclo,
    referenciaIntento,
    datosCiclo
) {
    try {
        if (
            !transaccion ||
            !referenciaCiclo ||
            !referenciaIntento ||
            !datosCiclo
        ) {
            return {
                correcto: false,
                error: "No se recibieron las referencias necesarias para calificar el intento."
            };
        }

        const referenciaPreguntasIntento = referenciaIntento
            .collection("preguntas")
            .orderBy("orden", "asc");

        let preguntasSnapshot = await transaccion.get(
            referenciaPreguntasIntento
        );

        if (preguntasSnapshot.empty) {
            preguntasSnapshot = await transaccion.get(
                referenciaCiclo.collection("preguntas").orderBy("orden", "asc")
            );
        }

        const respuestasSnapshot = await transaccion.get(
            referenciaIntento.collection("respuestas")
        );

        const preguntas = preguntasSnapshot.docs.map(documento => {
            const datos = documento.data();

            return {
                id: documento.id,
                preguntaOriginalId: datos.preguntaOriginalId,
                numeroOriginal: datos.numeroOriginal,
                tipo: datos.tipo,
                pregunta: datos.pregunta
            };
        });

        const respuestas = respuestasSnapshot.docs.map(documento => {
            const datos = documento.data();

            return {
                preguntaId: documento.id,
                respuesta: datos.respuesta
            };
        });

        const resultado = prepararCalificacionIntento(
            preguntas,
            respuestas,
            datosCiclo.configuracionSnapshot?.puntuacion
        );

        if (!resultado.correcto) {
            return resultado;
        }

        const preguntasCalificadas = resultado.preguntas.map(item => ({
            preguntaId: item.preguntaId,
            preguntaOriginalId: item.preguntaOriginalId,
            numeroOriginal: item.numeroOriginal,
            tipo: item.tipo,
            clasificacion: item.clasificacion,
            respuesta: item.respuesta ?? null,
            correcta: item.correcta,
            estadoCorreccion: item.estadoCorreccion,
            puntuacionMaxima: item.puntuacionMaxima,
            puntuacionObtenida: item.puntuacionObtenida
        }));

        const documentoCalificacion = {
            version: 1,
            resumen: resultado.resumen,
            preguntas: preguntasCalificadas,
            fechaCalificacion: FieldValue.serverTimestamp()
        };

        const tamanoEstimado = Buffer.byteLength(
            JSON.stringify({
                version: documentoCalificacion.version,
                resumen: documentoCalificacion.resumen,
                preguntas: documentoCalificacion.preguntas
            }),
            "utf8"
        );

        if (tamanoEstimado > 900 * 1024) {
            return {
                correcto: false,
                error: "La calificacion preparada supera el tamano seguro permitido para un documento."
            };
        }

        return {
            correcto: true,
            referenciaCalificacion: referenciaIntento
                .collection("calificacion")
                .doc("resultado"),
            documentoCalificacion,
            resumen: resultado.resumen
        };
    } catch (error) {
        return {
            correcto: false,
            error: "No se pudo preparar la calificacion desde los datos guardados: " +
                (error && error.message ? error.message : "error desconocido")
        };
    }
}

function prepararCalificacionIntentoPerdido(preparado) {
    const documento = preparado.documentoCalificacion;

    return {
        ...documento,
        resumen: {
            ...documento.resumen,
            puntuacionAutomaticaObtenida: 0,
            puntuacionManualPendiente: 0,
            puntuacionManualObtenida: 0,
            puntuacionObtenidaProvisional: 0,
            puntuacionPendiente: 0,
            requiereCorreccionManual: false,
            estadoCorreccion: "completada"
        },
        preguntas: documento.preguntas.map(pregunta => ({
            ...pregunta,
            correcta: null,
            estadoCorreccion: "no_aplica",
            puntuacionObtenida: 0
        }))
    };
}
module.exports = {
    prepararCalificacionIntentoEnTransaccion,
    prepararCalificacionIntentoPerdido
};