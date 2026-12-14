import { normalizarBloquePreguntas } from "./normalizador-preguntas.js";

export function procesarVerdaderoFalso(texto) {
    const preguntasAceptadas = [];
    const preguntasRechazadas = [];

    const rechazar = (numero, enunciado, errores) => {
        preguntasRechazadas.push({
            numero,
            enunciado: enunciado || "No se pudo identificar el enunciado.",
            errores
        });
    };

    if (typeof texto !== "string" || !texto.trim()) {
        rechazar(1, "", [{
            campo: "BLOQUE",
            motivo: "El contenido esta vacio o no es texto.",
            correccion: "Proporciona el bloque de preguntas generado por NotebookLM."
        }]);

        return {
            tipo: "verdadero-falso",
            totalProcesadas: 0,
            totalAceptadas: 0,
            totalRechazadas: 1,
            preguntasAceptadas,
            preguntasRechazadas
        };
    }

    // NORMALIZACION COMUN DEL BLOQUE COMPLETO
    const normalizacion = normalizarBloquePreguntas(texto);

    // REGISTRAR ERRORES ESTRUCTURALES
    normalizacion.errores.forEach(error => {
        rechazar(error.numero, "", [{
            campo: error.tipo ? "FIN_PREGUNTA" : "BLOQUE",
            motivo: error.motivo,
            correccion: error.motivo.includes("FIN_PREGUNTA")
                ? "Anade [FIN_PREGUNTA] al final de la pregunta."
                : "Revisa la estructura del bloque y las etiquetas de las preguntas."
        }]);
    });

    // PROCESAR CADA PREGUNTA RECUPERADA
    normalizacion.preguntas.forEach(pregunta => {
        const numero = pregunta.numero;
        const campos = pregunta.campos;
        const errores = [];

        if (pregunta.tipo !== "VERDADERO_FALSO") {
            rechazar(numero, campos.PREGUNTA || "", [{
                campo: "TIPO",
                motivo: "El bloque no corresponde al tipo verdadero o falso.",
                correccion: "Utiliza el motor correspondiente al tipo de pregunta."
            }]);
            return;
        }

        const permitidas = [
            "PREGUNTA",
            "RESPUESTA_CORRECTA",
            "EXPLICACION_VERDADERO",
            "EXPLICACION_FALSO"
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
                    motivo: "La etiqueta no pertenece al formato verdadero o falso.",
                    correccion: "Utiliza unicamente las etiquetas del formato aprobado."
                });
            }
        });

        // VALIDAR CAMPOS OBLIGATORIOS
        permitidas.forEach(etiqueta => {
            if (!Object.prototype.hasOwnProperty.call(campos, etiqueta)) {
                errores.push({
                    campo: etiqueta,
                    motivo: "Falta esta etiqueta obligatoria.",
                    correccion: `Anade [${etiqueta}] y su contenido correspondiente.`
                });
            }
        });

        // VALIDAR CAMPOS QUE NO PUEDEN ESTAR VACIOS
        permitidas.forEach(etiqueta => {
            if (
                Object.prototype.hasOwnProperty.call(campos, etiqueta) &&
                !campos[etiqueta].trim()
            ) {
                errores.push({
                    campo: etiqueta,
                    motivo: "El campo obligatorio esta vacio.",
                    correccion: "Completa este campo con informacion valida."
                });
            }
        });

        // NORMALIZAR Y VALIDAR LA RESPUESTA CORRECTA
        const respuestaCorrecta = (
            campos.RESPUESTA_CORRECTA || ""
        ).trim().toUpperCase();

        if (
            respuestaCorrecta &&
            !["VERDADERO", "FALSO"].includes(respuestaCorrecta)
        ) {
            errores.push({
                campo: "RESPUESTA_CORRECTA",
                motivo: "La respuesta debe ser VERDADERO o FALSO.",
                correccion: "Escribe unicamente VERDADERO o FALSO."
            });
        }

        if (errores.length > 0) {
            rechazar(numero, campos.PREGUNTA || "", errores);
            return;
        }

        preguntasAceptadas.push({
            tipo: "verdadero-falso",
            enunciado: campos.PREGUNTA.trim(),
            respuestaCorrecta,
            explicacionVerdadero: campos.EXPLICACION_VERDADERO.trim(),
            explicacionFalso: campos.EXPLICACION_FALSO.trim()
        });
    });

    const totalProcesadas =
        normalizacion.preguntas.length +
        normalizacion.errores.filter(
            error => error.numero > 0 && error.tipo
        ).length;

    return {
        tipo: "verdadero-falso",
        totalProcesadas,
        totalAceptadas: preguntasAceptadas.length,
        totalRechazadas: preguntasRechazadas.length,
        preguntasAceptadas,
        preguntasRechazadas
    };
}