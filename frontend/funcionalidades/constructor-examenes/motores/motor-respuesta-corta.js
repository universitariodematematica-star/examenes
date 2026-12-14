import { normalizarBloquePreguntas } from "./normalizador-preguntas.js";

export function procesarRespuestaCorta(texto) {
    const preguntasAceptadas = [];
    const preguntasRechazadas = [];

    const rechazar = (numero, enunciado, errores) => {
        preguntasRechazadas.push({
            numero,
            enunciado: enunciado || "No se pudo identificar la pregunta.",
            errores
        });
    };

    if (typeof texto !== "string" || !texto.trim()) {
        rechazar(1, "", [{
            campo: "BLOQUE",
            motivo: "El contenido está vacío o no es texto.",
            correccion: "Proporciona el bloque de preguntas generado por NotebookLM."
        }]);

        return {
            tipo: "respuesta-corta",
            totalProcesadas: 0,
            totalAceptadas: 0,
            totalRechazadas: 1,
            preguntasAceptadas,
            preguntasRechazadas
        };
    }

    // NORMALIZACIÓN COMÚN DEL BLOQUE COMPLETO
    const normalizacion = normalizarBloquePreguntas(texto);

    // REGISTRAR ERRORES ESTRUCTURALES
    normalizacion.errores.forEach(error => {
        rechazar(
            error.numero,
            "",
            [{
                campo: error.tipo ? "FIN_PREGUNTA" : "BLOQUE",
                motivo: error.motivo,
                correccion: error.motivo.includes("FIN_PREGUNTA")
                    ? "Añade [FIN_PREGUNTA] al final de la pregunta."
                    : "Revisa la estructura del bloque y las etiquetas de las preguntas."
            }]
        );
    });

    // PROCESAR CADA PREGUNTA RECUPERADA
    normalizacion.preguntas.forEach(pregunta => {
        const numero = pregunta.numero;
        const campos = pregunta.campos;
        const errores = [];

        if (pregunta.tipo !== "RESPUESTA_CORTA") {
            rechazar(numero, "", [{
                campo: "TIPO",
                motivo: "El bloque no corresponde a una pregunta de respuesta corta.",
                correccion: "Utiliza el motor correspondiente al tipo de pregunta."
            }]);
            return;
        }

        const permitidas = [
            "PREGUNTA",
            "RESPUESTA_ESPERADA",
            "RESPUESTAS_EQUIVALENTES",
            "CRITERIO_EVALUACION"
        ];

        // ERRORES DETECTADOS POR EL NORMALIZADOR
        pregunta.errores.forEach(error => {
            errores.push({
                campo: error.campo,
                motivo: error.motivo,
                correccion: error.campo === "TEXTO_INICIAL"
                    ? "Coloca el contenido dentro de su etiqueta correspondiente."
                    : "Revisa la estructura y las etiquetas de este campo."
            });
        });

        // VALIDAR ETIQUETAS PERMITIDAS
        pregunta.todasLasApariciones.forEach(campo => {
            if (!permitidas.includes(campo.nombre)) {
                errores.push({
                    campo: campo.nombre,
                    motivo: "La etiqueta no pertenece a este formato.",
                    correccion: "Utiliza las cuatro etiquetas del formato aprobado."
                });
            }
        });

        // VALIDAR CAMPOS OBLIGATORIOS
        permitidas.forEach(etiqueta => {
            if (!Object.prototype.hasOwnProperty.call(campos, etiqueta)) {
                errores.push({
                    campo: etiqueta,
                    motivo: "Falta esta etiqueta obligatoria.",
                    correccion: `Añade [${etiqueta}] y su contenido.`
                });
            }
        });

        // VALIDAR CAMPOS QUE NO PUEDEN ESTAR VACÍOS
        [
            "PREGUNTA",
            "RESPUESTA_ESPERADA",
            "CRITERIO_EVALUACION"
        ].forEach(etiqueta => {
            if (
                Object.prototype.hasOwnProperty.call(campos, etiqueta) &&
                !campos[etiqueta].trim()
            ) {
                errores.push({
                    campo: etiqueta,
                    motivo: "El campo está vacío.",
                    correccion: "Completa el campo con información válida."
                });
            }
        });

        const enunciado = campos.PREGUNTA || "";

        if (errores.length > 0) {
            rechazar(numero, enunciado, errores);
            return;
        }

        // CONSERVAR LAS RESPUESTAS COMO REFERENCIA PARA EL DOCENTE
        preguntasAceptadas.push({
            tipo: "respuesta-corta",
            pregunta: enunciado.trim(),
            respuestaEsperada: campos.RESPUESTA_ESPERADA.trim(),
            respuestasEquivalentes: campos.RESPUESTAS_EQUIVALENTES.trim(),
            criterioEvaluacion: campos.CRITERIO_EVALUACION.trim()
        });
    });

    const totalProcesadas =
        normalizacion.preguntas.length +
        normalizacion.errores.filter(
            error => error.numero > 0 && error.tipo
        ).length;

    return {
        tipo: "respuesta-corta",
        totalProcesadas,
        totalAceptadas: preguntasAceptadas.length,
        totalRechazadas: preguntasRechazadas.length,
        preguntasAceptadas,
        preguntasRechazadas
    };
}
