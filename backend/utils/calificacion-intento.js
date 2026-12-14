"use strict";

function prepararCalificacionIntento(preguntas, respuestas, configuracionPuntuacion) {
    try {
        if (!Array.isArray(preguntas) || preguntas.length === 0) {
            return { correcto: false, error: "El intento no contiene preguntas seleccionadas." };
        }
        if (!Array.isArray(respuestas)) {
            return { correcto: false, error: "Las respuestas del intento no tienen un formato valido." };
        }
        const configuracion = configuracionPuntuacion;
        if (!configuracion || typeof configuracion !== "object" || Array.isArray(configuracion)) {
            return { correcto: false, error: "No existe una configuracion de puntuacion valida." };
        }
        const puntuacionMaxima = Number(configuracion.puntuacionMaxima);
        const modalidad = configuracion.modalidad;
        if (!Number.isFinite(puntuacionMaxima) || puntuacionMaxima <= 0) {
            return { correcto: false, error: "La puntuacion maxima del examen no es valida." };
        }
        if (modalidad !== "uniforme" && modalidad !== "individual") {
            return { correcto: false, error: "La modalidad de puntuacion no es valida." };
        }
        if (modalidad === "uniforme" &&
            (!Number.isFinite(Number(configuracion.valorUniforme)) || Number(configuracion.valorUniforme) <= 0)) {
            return { correcto: false, error: "El valor uniforme por pregunta no es valido." };
        }
        if (modalidad === "individual" &&
            (!configuracion.valoresIndividuales ||
             typeof configuracion.valoresIndividuales !== "object" ||
             Array.isArray(configuracion.valoresIndividuales))) {
            return { correcto: false, error: "Los valores individuales de puntuacion no son validos." };
        }

        const respuestasPorPregunta = new Map();
        for (const item of respuestas) {
            if (!item || typeof item !== "object" || typeof item.preguntaId !== "string" || !item.preguntaId.trim()) {
                return { correcto: false, error: "Existe una respuesta sin identificador de pregunta valido." };
            }
            if (respuestasPorPregunta.has(item.preguntaId)) {
                return { correcto: false, error: "Existe mas de una respuesta para la misma pregunta." };
            }
            respuestasPorPregunta.set(item.preguntaId, item.respuesta);
        }

        const tiposAutomaticos = new Set([
            "seleccion-unica",
            "seleccion-simple-inversa",
            "seleccion-multiple",
            "verdadero-falso",
            "completacion-opciones"
        ]);
        const tiposManuales = new Set([
            "respuesta-corta",
            "desarrollo",
            "completacion-escritura"
        ]);
        const idsPreguntas = new Set();
        const detalle = [];
        let sumaPesos = 0;

        for (const item of preguntas) {
            if (!item || typeof item !== "object") {
                return { correcto: false, error: "Existe una pregunta seleccionada con formato invalido." };
            }
            const preguntaId = item.preguntaId || item.id || item.preguntaOriginalId;
            const preguntaOriginalId = item.preguntaOriginalId || preguntaId;
            const contenido = item.pregunta;
            const tipo = String(item.tipo || (contenido && contenido.tipo) || "").trim().toLowerCase().replace(/_/g, "-");
            if (typeof preguntaId !== "string" || !preguntaId.trim() || idsPreguntas.has(preguntaId)) {
                return { correcto: false, error: "Hay identificadores de preguntas vacios o duplicados." };
            }
            if (!contenido || typeof contenido !== "object" || Array.isArray(contenido)) {
                return { correcto: false, error: "Una pregunta seleccionada no contiene su estructura original." };
            }
            if (!tiposAutomaticos.has(tipo) && !tiposManuales.has(tipo)) {
                return { correcto: false, error: "Existe un tipo de pregunta no reconocido: " + tipo };
            }
            idsPreguntas.add(preguntaId);
            const peso = modalidad === "uniforme"
                ? Number(configuracion.valorUniforme)
                : Number(configuracion.valoresIndividuales[preguntaOriginalId]);
            if (!Number.isFinite(peso) || peso <= 0) {
                return { correcto: false, error: "No se encontro un peso valido para la pregunta " + preguntaId + "." };
            }
            sumaPesos += peso;
            detalle.push({
                preguntaId,
                preguntaOriginalId,
                numeroOriginal: item.numeroOriginal,
                tipo,
                clasificacion: tiposAutomaticos.has(tipo) ? "automatica" : "manual",
                peso,
                contenido,
                respuesta: respuestasPorPregunta.has(preguntaId) ? respuestasPorPregunta.get(preguntaId) : undefined
            });
        }

        if (!Number.isFinite(sumaPesos) || sumaPesos <= 0) {
            return { correcto: false, error: "La suma de los pesos de las preguntas no es valida." };
        }
        const factorNormalizacion = puntuacionMaxima / sumaPesos;
        const tolerancia = Math.max(1, puntuacionMaxima) * 1e-10;
        const resultadoPreguntas = [];
        let puntuacionAutomaticaMaxima = 0;
        let puntuacionAutomaticaObtenida = 0;
        let puntuacionManualMaxima = 0;
        let puntuacionManualPendiente = 0;

        for (const item of detalle) {
            const puntuacionMaximaPregunta = item.peso * factorNormalizacion;
            const respuesta = item.respuesta;
            let puntuacionObtenida = 0;
            let correcta = null;
            let estadoCorreccion = "no_aplica";

            if (item.clasificacion === "automatica") {
                puntuacionAutomaticaMaxima += puntuacionMaximaPregunta;
                if (item.tipo === "seleccion-unica" ||
                    item.tipo === "seleccion-simple-inversa" ||
                    item.tipo === "completacion-opciones") {
                    correcta = typeof respuesta === "string" &&
                        respuesta.trim() !== "" &&
                        respuesta === item.contenido.respuestaCorrectaId;
                } else if (item.tipo === "seleccion-multiple") {
                    const correctas = item.contenido.respuestasCorrectasIds;
                    const respuestaMultiple = respuesta === undefined || respuesta === null ? [] : respuesta;
                    if (!Array.isArray(correctas) || correctas.length === 0 || !Array.isArray(respuestaMultiple)) {
                        return { correcto: false, error: "La clave o respuesta de seleccion multiple no tiene formato valido." };
                    }
                    const conjuntoCorrectas = new Set(correctas);
                    const conjuntoRespuesta = new Set(respuestaMultiple);
                    correcta = conjuntoCorrectas.size === correctas.length &&
                        conjuntoRespuesta.size === respuestaMultiple.length &&
                        conjuntoCorrectas.size === conjuntoRespuesta.size &&
                        Array.from(conjuntoCorrectas).every(id => conjuntoRespuesta.has(id));
                } else if (item.tipo === "verdadero-falso") {
                    const valorRespuesta = typeof respuesta === "string" ? respuesta.trim().toLowerCase() : "";
                    const valorCorrecto = typeof item.contenido.respuestaCorrecta === "string"
                        ? item.contenido.respuestaCorrecta.trim().toLowerCase()
                        : "";
                    if (valorCorrecto !== "verdadero" && valorCorrecto !== "falso") {
                        return { correcto: false, error: "La clave de verdadero/falso no es valida." };
                    }
                    correcta = valorRespuesta !== "" && valorRespuesta === valorCorrecto;
                }
                puntuacionObtenida = correcta ? puntuacionMaximaPregunta : 0;
                puntuacionAutomaticaObtenida += puntuacionObtenida;
            } else {
                puntuacionManualMaxima += puntuacionMaximaPregunta;
                let contestada = false;
                if (item.tipo === "completacion-escritura") {
                    if (respuesta && typeof respuesta === "object" && !Array.isArray(respuesta)) {
                        contestada = Object.values(respuesta).some(valor =>
                            typeof valor === "string" && valor.trim() !== ""
                        );
                    }
                } else {
                    contestada = typeof respuesta === "string" && respuesta.trim() !== "";
                }
                estadoCorreccion = contestada ? "pendiente" : "sin_respuesta";
                if (contestada) {
                    puntuacionManualPendiente += puntuacionMaximaPregunta;
                }
            }

            resultadoPreguntas.push({
                preguntaId: item.preguntaId,
                preguntaOriginalId: item.preguntaOriginalId,
                numeroOriginal: item.numeroOriginal,
                tipo: item.tipo,
                clasificacion: item.clasificacion,
                respuesta: respuesta === undefined ? null : respuesta,
                correcta,
                estadoCorreccion,
                puntuacionMaxima: puntuacionMaximaPregunta,
                puntuacionObtenida
            });
        }

        if (Math.abs((puntuacionAutomaticaMaxima + puntuacionManualMaxima) - puntuacionMaxima) > tolerancia) {
            return { correcto: false, error: "La distribucion de puntuaciones no coincide con la puntuacion maxima del examen." };
        }

        const requiereCorreccionManual = puntuacionManualPendiente > tolerancia;
        return {
            correcto: true,
            preguntas: resultadoPreguntas,
            resumen: {
                puntuacionMaxima,
                puntuacionAutomaticaMaxima,
                puntuacionAutomaticaObtenida,
                puntuacionManualMaxima,
                puntuacionManualPendiente,
                puntuacionManualObtenida: 0,
                puntuacionObtenidaProvisional: puntuacionAutomaticaObtenida,
                puntuacionPendiente: puntuacionManualPendiente,
                requiereCorreccionManual,
                estadoCorreccion: requiereCorreccionManual ? "pendiente" : "completada"
            }
        };
    } catch (error) {
        return {
            correcto: false,
            error: "No se pudo preparar la calificacion del intento: " + (error && error.message ? error.message : "error desconocido")
        };
    }
}

module.exports = { prepararCalificacionIntento };
