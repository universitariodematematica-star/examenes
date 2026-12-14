import {
    normalizarBloquePreguntas,
    normalizarRespuestasNumeradas
} from "./normalizador-preguntas.js";

export function procesarCompletacionEscritura(texto) {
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
            tipo: "completacion-escritura",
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

        if (pregunta.tipo !== "COMPLETACION_ESCRITURA") {
            rechazar(numero, "", [{
                campo: "TIPO",
                motivo: "El bloque no corresponde a completación mediante escritura.",
                correccion: "Utiliza el motor correspondiente al tipo de pregunta."
            }]);
            return;
        }

        const permitidas = [
            "ENUNCIADO",
            "RESPUESTAS_ESPERADAS",
            "RESPUESTAS_EQUIVALENTES",
            "CRITERIOS_EVALUACION"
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

        // VALIDAR CAMPOS VACÍOS
        permitidas.forEach(etiqueta => {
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

        const enunciado = campos.ENUNCIADO || "";

        // NORMALIZAR RESPUESTAS ESPERADAS Y EQUIVALENTES
        const extraerRespuestas = (nombreCampo) => {
            const contenido = campos[nombreCampo] || "";

            if (!contenido.trim()) {
                return [];
            }

            const resultado = normalizarRespuestasNumeradas(contenido);

            if (!resultado.valido) {
                resultado.errores.forEach(motivo => {
                    errores.push({
                        campo: nombreCampo,
                        motivo,
                        correccion: "Utiliza el formato Espacio 1: respuesta, con numeración consecutiva y valores completos."
                    });
                });
            }

            return resultado.respuestas;
        };

        const esperadas = extraerRespuestas("RESPUESTAS_ESPERADAS");
        const equivalentes = extraerRespuestas("RESPUESTAS_EQUIVALENTES");

        // COMPROBAR CORRESPONDENCIA ENTRE ENUNCIADO Y RESPUESTAS
        const cantidadEnunciados = (
            enunciado.match(/_{3,}|□+/g) || []
        ).length;

        if (
            enunciado &&
            cantidadEnunciados !== esperadas.length
        ) {
            errores.push({
                campo: "ENUNCIADO",
                motivo: `El enunciado contiene ${cantidadEnunciados} espacios en blanco, pero se encontraron ${esperadas.length} respuestas esperadas.`,
                correccion: "Haz coincidir la cantidad de espacios del enunciado con las respuestas esperadas."
            });
        }

        if (equivalentes.length !== esperadas.length) {
            errores.push({
                campo: "RESPUESTAS_EQUIVALENTES",
                motivo: "La cantidad de respuestas equivalentes no coincide con la cantidad de espacios.",
                correccion: "Incluye una entrada numerada por cada espacio."
            });
        }

        // CONSTRUIR LOS ESPACIOS DE RESPUESTA
        const espacios = esperadas.map((respuesta, indice) => {
            const equivalentesEspacio = equivalentes[indice];

            const alternativas = equivalentesEspacio
                ? equivalentesEspacio.valor
                    .split("/")
                    .map(valor => valor.trim())
                    .filter(Boolean)
                : [];

            return {
                numero: respuesta.numero,
                respuestaEsperada: respuesta.valor,
                respuestasEquivalentes: [
                    ...new Set(
                        alternativas.filter(
                            alternativa =>
                                alternativa.toLowerCase() !==
                                respuesta.valor.toLowerCase()
                        )
                    )
                ]
            };
        });

        if (errores.length > 0) {
            rechazar(numero, enunciado, errores);
            return;
        }

        preguntasAceptadas.push({
            tipo: "completacion-escritura",
            enunciado,
            espacios,
            criteriosEvaluacion: campos.CRITERIOS_EVALUACION.trim()
        });
    });

    const totalProcesadas =
        normalizacion.preguntas.length +
        normalizacion.errores.filter(
            error => error.numero > 0 && error.tipo
        ).length;

    return {
        tipo: "completacion-escritura",
        totalProcesadas,
        totalAceptadas: preguntasAceptadas.length,
        totalRechazadas: preguntasRechazadas.length,
        preguntasAceptadas,
        preguntasRechazadas
    };
}
