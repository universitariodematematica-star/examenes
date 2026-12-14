import { normalizarBloquePreguntas } from "./normalizador-preguntas.js";

export function procesarSeleccionMultiple(texto) {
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
            motivo: "El contenido está vacío o no es texto.",
            correccion: "Proporciona el bloque de preguntas generado por NotebookLM."
        }]);

        return {
            tipo: "seleccion-multiple",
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
        rechazar(error.numero, "", [{
            campo: error.tipo ? "FIN_PREGUNTA" : "BLOQUE",
            motivo: error.motivo,
            correccion: error.motivo.includes("FIN_PREGUNTA")
                ? "Añade [FIN_PREGUNTA] al final de la pregunta."
                : "Revisa la estructura del bloque y las etiquetas de las preguntas."
        }]);
    });

    // PROCESAR CADA PREGUNTA RECUPERADA
    normalizacion.preguntas.forEach(pregunta => {
        const numero = pregunta.numero;
        const campos = pregunta.campos;
        const errores = [];

        if (pregunta.tipo !== "SELECCION_MULTIPLE") {
            rechazar(numero, campos.PREGUNTA || "", [{
                campo: "TIPO",
                motivo: "El bloque no corresponde al tipo selección múltiple.",
                correccion: "Utiliza el motor correspondiente al tipo de pregunta."
            }]);
            return;
        }

        const letras = ["A", "B", "C", "D", "E", "F"];

        const permitidas = [
            "PREGUNTA",
            ...letras.map(letra => `OPCION_${letra}`),
            "RESPUESTAS_CORRECTAS",
            "EXPLICACION_CORRECTA",
            ...letras.map(letra => `EXPLICACION_${letra}`)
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
                    motivo: "La etiqueta no pertenece al formato de selección múltiple.",
                    correccion: "Utiliza únicamente las etiquetas del formato aprobado."
                });
            }
        });

        // VALIDAR CAMPOS OBLIGATORIOS
        permitidas.forEach(etiqueta => {
            if (!Object.prototype.hasOwnProperty.call(campos, etiqueta)) {
                errores.push({
                    campo: etiqueta,
                    motivo: "Falta esta etiqueta obligatoria.",
                    correccion: `Añade [${etiqueta}] y su contenido correspondiente.`
                });
            }
        });

        // VALIDAR CAMPOS QUE NO PUEDEN ESTAR VACÍOS
        [
            "PREGUNTA",
            ...letras.map(letra => `OPCION_${letra}`),
            "RESPUESTAS_CORRECTAS",
            "EXPLICACION_CORRECTA"
        ].forEach(etiqueta => {
            if (
                Object.prototype.hasOwnProperty.call(campos, etiqueta) &&
                !campos[etiqueta].trim()
            ) {
                errores.push({
                    campo: etiqueta,
                    motivo: "El campo obligatorio está vacío.",
                    correccion: "Completa este campo con información válida."
                });
            }
        });

        // VALIDAR QUE EXISTAN EXACTAMENTE DOS RESPUESTAS CORRECTAS DISTINTAS
        const textoRespuestas = (campos.RESPUESTAS_CORRECTAS || "")
            .trim()
            .toUpperCase();

        const coincidencia = textoRespuestas.match(
            /^([A-F])\s*,\s*([A-F])$/
        );

        let respuestasCorrectas = [];

        if (!coincidencia) {
            errores.push({
                campo: "RESPUESTAS_CORRECTAS",
                motivo: "Se deben indicar exactamente dos letras de respuesta, separadas por una coma.",
                correccion: "Escribe dos letras distintas entre A y F. Ejemplo: B, E."
            });
        } else if (coincidencia[1] === coincidencia[2]) {
            errores.push({
                campo: "RESPUESTAS_CORRECTAS",
                motivo: "Las dos respuestas correctas deben ser diferentes.",
                correccion: "Indica dos letras distintas entre A y F."
            });
        } else {
            respuestasCorrectas = [coincidencia[1], coincidencia[2]];
        }

        // VALIDAR EXPLICACIONES DE LAS SEIS OPCIONES
        if (respuestasCorrectas.length === 2) {
            letras.forEach(letra => {
                const explicacion = (
                    campos[`EXPLICACION_${letra}`] || ""
                ).trim();

                if (respuestasCorrectas.includes(letra) && explicacion) {
                    errores.push({
                        campo: `EXPLICACION_${letra}`,
                        motivo: "La opción correcta tiene una explicación individual. Su justificación debe estar en EXPLICACION_CORRECTA.",
                        correccion: "Deja vacío este campo y conserva la justificación en EXPLICACION_CORRECTA."
                    });
                }

                if (
                    !respuestasCorrectas.includes(letra) &&
                    !explicacion
                ) {
                    errores.push({
                        campo: `EXPLICACION_${letra}`,
                        motivo: "El distractor no tiene explicación individual.",
                        correccion: "Explica por qué esta opción es incorrecta."
                    });
                }
            });
        }

        if (errores.length > 0) {
            rechazar(numero, campos.PREGUNTA || "", errores);
            return;
        }

        const opciones = letras.map(letra => ({
            letra,
            texto: campos[`OPCION_${letra}`].trim(),
            esCorrecta: respuestasCorrectas.includes(letra),
            explicacion: respuestasCorrectas.includes(letra)
                ? ""
                : campos[`EXPLICACION_${letra}`].trim()
        }));

        preguntasAceptadas.push({
            tipo: "seleccion-multiple",
            enunciado: campos.PREGUNTA.trim(),
            opciones,
            respuestasCorrectas,
            explicacionCorrecta: campos.EXPLICACION_CORRECTA.trim()
        });
    });

    const totalProcesadas =
        normalizacion.preguntas.length +
        normalizacion.errores.filter(
            error => error.numero > 0 && error.tipo
        ).length;

    return {
        tipo: "seleccion-multiple",
        totalProcesadas,
        totalAceptadas: preguntasAceptadas.length,
        totalRechazadas: preguntasRechazadas.length,
        preguntasAceptadas,
        preguntasRechazadas
    };
}