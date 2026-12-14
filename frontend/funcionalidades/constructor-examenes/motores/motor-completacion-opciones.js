import { normalizarBloquePreguntas } from "./normalizador-preguntas.js";

export function procesarCompletacionOpciones(texto) {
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
            tipo: "completacion-opciones",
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

        if (pregunta.tipo !== "COMPLETACION_OPCIONES") {
            rechazar(numero, campos.ENUNCIADO || "", [{
                campo: "TIPO",
                motivo: "El bloque no corresponde al tipo completación con opciones.",
                correccion: "Utiliza el motor correspondiente al tipo de pregunta."
            }]);
            return;
        }

        const permitidas = [
            "ENUNCIADO",
            "OPCIONES",
            "RESPUESTA_CORRECTA",
            "EXPLICACION"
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
                    motivo: "La etiqueta no pertenece al formato de completación con opciones.",
                    correccion: "Utiliza únicamente las cuatro etiquetas del formato aprobado."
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
        permitidas.forEach(etiqueta => {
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

        const enunciado = campos.ENUNCIADO || "";

        // VALIDAR QUE EXISTA EXACTAMENTE UN ESPACIO EN BLANCO
        if (enunciado.trim()) {
            const espacios = enunciado.match(/_+/g) || [];

            if (
                espacios.length !== 1 ||
                espacios[0] !== "__________"
            ) {
                errores.push({
                    campo: "ENUNCIADO",
                    motivo: "El enunciado debe contener exactamente un espacio en blanco de diez guiones bajos.",
                    correccion: "Utiliza exactamente una vez el marcador __________."
                });
            }
        }

        // INTERPRETAR Y VALIDAR LAS CUATRO OPCIONES
        const letras = ["A", "B", "C", "D"];
        const opcionesPorLetra = new Map();

        if (campos.OPCIONES && campos.OPCIONES.trim()) {
            const lineas = campos.OPCIONES
                .split(/\r?\n/)
                .map(linea => linea.trim())
                .filter(Boolean);

            if (lineas.length !== 4) {
                errores.push({
                    campo: "OPCIONES",
                    motivo: `Se encontraron ${lineas.length} alternativas. Deben existir exactamente cuatro.`,
                    correccion: "Incluye una alternativa A), una B), una C) y una D)."
                });
            }

            lineas.forEach((linea, indice) => {
                const coincidencia = linea.match(/^([A-D])\)\s*(.*)$/);

                if (!coincidencia) {
                    errores.push({
                        campo: "OPCIONES",
                        motivo: `La alternativa de la línea ${indice + 1} no tiene el formato A), B), C) o D).`,
                        correccion: "Identifica cada alternativa con su letra seguida de un paréntesis de cierre."
                    });
                    return;
                }

                const letra = coincidencia[1];
                const contenido = coincidencia[2].trim();

                if (opcionesPorLetra.has(letra)) {
                    errores.push({
                        campo: "OPCIONES",
                        motivo: `La alternativa ${letra} aparece más de una vez.`,
                        correccion: "Utiliza una sola vez cada letra de A a D."
                    });
                    return;
                }

                opcionesPorLetra.set(letra, contenido);

                if (!contenido) {
                    errores.push({
                        campo: `OPCION_${letra}`,
                        motivo: "La alternativa está vacía.",
                        correccion: "Añade el contenido de esta alternativa."
                    });
                }
            });

            letras.forEach(letra => {
                if (!opcionesPorLetra.has(letra)) {
                    errores.push({
                        campo: `OPCION_${letra}`,
                        motivo: `Falta la alternativa ${letra}.`,
                        correccion: `Añade la alternativa ${letra}) con su contenido.`
                    });
                }
            });
        }

        // VALIDAR LA RESPUESTA CORRECTA
        const respuesta = (campos.RESPUESTA_CORRECTA || "")
            .trim()
            .toUpperCase();

        if (
            campos.RESPUESTA_CORRECTA &&
            !["A", "B", "C", "D"].includes(respuesta)
        ) {
            errores.push({
                campo: "RESPUESTA_CORRECTA",
                motivo: "La respuesta correcta debe ser una única letra entre A y D.",
                correccion: "Escribe únicamente A, B, C o D."
            });
        } else if (
            ["A", "B", "C", "D"].includes(respuesta) &&
            opcionesPorLetra.size > 0 &&
            !opcionesPorLetra.has(respuesta)
        ) {
            errores.push({
                campo: "RESPUESTA_CORRECTA",
                motivo: "La letra indicada no corresponde a una alternativa disponible.",
                correccion: "Selecciona una de las cuatro alternativas presentadas."
            });
        }

        if (errores.length > 0) {
            rechazar(numero, enunciado, errores);
            return;
        }

        // CONSTRUIR LAS OPCIONES EN ORDEN ESTANDARIZADO
        const opciones = letras.map(letra => ({
            letra,
            texto: opcionesPorLetra.get(letra),
            esCorrecta: letra === respuesta
        }));

        preguntasAceptadas.push({
            tipo: "completacion-opciones",
            enunciado: enunciado.trim(),
            opciones,
            respuestaCorrecta: respuesta,
            explicacion: campos.EXPLICACION.trim()
        });
    });

    const totalProcesadas =
        normalizacion.preguntas.length +
        normalizacion.errores.filter(
            error => error.numero > 0 && error.tipo
        ).length;

    return {
        tipo: "completacion-opciones",
        totalProcesadas,
        totalAceptadas: preguntasAceptadas.length,
        totalRechazadas: preguntasRechazadas.length,
        preguntasAceptadas,
        preguntasRechazadas
    };
}
