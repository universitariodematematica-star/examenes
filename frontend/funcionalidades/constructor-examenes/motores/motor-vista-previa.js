export function crearRenderizadoresVistaPrevia(listaPreguntasPreview, estadoVistaPrevia) {
function crearElementoPreview(etiqueta, clase, contenido) {
    const elemento = document.createElement(etiqueta);
    elemento.className = clase;
    elemento.textContent = contenido;
    return elemento;
}

function mostrarPreguntasCompletacion(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "COMPLETACIóN MEDIANTE ESCRITURA"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.enunciado
            )
        );

        pregunta.espacios.forEach(espacio => {
            const filaRespuesta = document.createElement("div");
            filaRespuesta.className = "fila-respuesta-escrita-preview";

            const respuesta = document.createElement("input");
            respuesta.type = "text";
            respuesta.className = "respuesta-escrita-preview";
            respuesta.placeholder = `Respuesta ${espacio.numero}`;
            respuesta.value = espacio.respuestaEsperada || "";
            respuesta.readOnly = true;
            respuesta.disabled = true;
            respuesta.setAttribute("aria-label", `Respuesta ${espacio.numero}`);

            filaRespuesta.appendChild(respuesta);

            if (Array.isArray(espacio.respuestasEquivalentes) && espacio.respuestasEquivalentes.length > 0) {
                const equivalencias = document.createElement("span");
                equivalencias.className = "equivalencias-respuesta-preview";
                equivalencias.textContent = `Equivalentes: ${espacio.respuestasEquivalentes.join(" / ")}`;
                filaRespuesta.appendChild(equivalencias);
            }

            tarjeta.appendChild(filaRespuesta);
        });

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasSeleccionUnica(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "SELECCIóN ÚNICA"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.enunciado
            )
        );

        const opciones = document.createElement("div");
        opciones.className = "opciones-pregunta-preview";

        pregunta.opciones.forEach((opcion, indiceOpcion) => {
            const elementoOpcion = document.createElement("div");
            elementoOpcion.className = "opcion-pregunta-preview";

            if (opcion.esCorrecta) {
                elementoOpcion.classList.add("opcion-correcta-preview");
            }

            elementoOpcion.appendChild(
                crearElementoPreview(
                    "span",
                    "marcador-opcion-preview",
                    String.fromCharCode(65 + indiceOpcion)
                )
            );

            const contenidoOpcion = document.createElement("div");

            contenidoOpcion.appendChild(
                crearElementoPreview("span", "", opcion.texto)
            );

            if (opcion.explicacion) {
                contenidoOpcion.appendChild(
                    crearElementoPreview(
                        "p",
                        "explicacion-opcion-preview",
                        opcion.explicacion
                    )
                );
            }

            elementoOpcion.appendChild(contenidoOpcion);
            opciones.appendChild(elementoOpcion);
        });

        tarjeta.appendChild(opciones);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "respuesta-correcta-preview",
                `Respuesta correcta: ${pregunta.respuestaCorrecta}`
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Justificación: ${pregunta.explicacionCorrecta}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasSeleccionMultiple(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "SELECCION MULTIPLE"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.enunciado
            )
        );

        const opciones = document.createElement("div");
        opciones.className = "opciones-pregunta-preview";

        pregunta.opciones.forEach(opcion => {
            const elementoOpcion = document.createElement("div");
            elementoOpcion.className = "opcion-pregunta-preview";

            if (opcion.esCorrecta) {
                elementoOpcion.classList.add("opcion-correcta-preview");
            }

            elementoOpcion.appendChild(
                crearElementoPreview(
                    "span",
                    "marcador-opcion-preview",
                    opcion.letra
                )
            );

            const contenidoOpcion = document.createElement("div");

            contenidoOpcion.appendChild(
                crearElementoPreview("span", "", opcion.texto)
            );

            if (opcion.explicacion) {
                contenidoOpcion.appendChild(
                    crearElementoPreview(
                        "p",
                        "explicacion-opcion-preview",
                        opcion.explicacion
                    )
                );
            }

            elementoOpcion.appendChild(contenidoOpcion);
            opciones.appendChild(elementoOpcion);
        });

        tarjeta.appendChild(opciones);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "respuesta-correcta-preview",
                `Respuestas correctas: ${pregunta.respuestasCorrectas.join(", ")}`
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Justificacion: ${pregunta.explicacionCorrecta}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasVerdaderoFalso(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "VERDADERO / FALSO"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.enunciado
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "respuesta-correcta-preview",
                `Respuesta correcta: ${pregunta.respuestaCorrecta}`
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Explicacion de VERDADERO: ${pregunta.explicacionVerdadero}`
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Explicacion de FALSO: ${pregunta.explicacionFalso}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasRespuestaCorta(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "RESPUESTA CORTA"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.pregunta
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "respuesta-correcta-preview",
                `Respuesta esperada: ${pregunta.respuestaEsperada}`
            )
        );

        if (pregunta.respuestasEquivalentes) {
            tarjeta.appendChild(
                crearElementoPreview(
                    "p",
                    "explicacion-correcta-preview",
                    `Respuestas equivalentes: ${pregunta.respuestasEquivalentes}`
                )
            );
        }

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Criterio de evaluación: ${pregunta.criterioEvaluacion}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasDesarrollo(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "DESARROLLO"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.pregunta
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Criterios de evaluacion: ${pregunta.criteriosEvaluacion}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasCompletacionOpciones(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "COMPLETACION CON OPCIONES"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.enunciado
            )
        );

        const opciones = document.createElement("div");
        opciones.className = "opciones-pregunta-preview";

        pregunta.opciones.forEach(opcion => {
            const elementoOpcion = document.createElement("div");
            elementoOpcion.className = "opcion-pregunta-preview";

            if (opcion.esCorrecta) {
                elementoOpcion.classList.add("opcion-correcta-preview");
            }

            elementoOpcion.appendChild(
                crearElementoPreview(
                    "span",
                    "marcador-opcion-preview",
                    opcion.letra
                )
            );

            const contenidoOpcion = document.createElement("div");

            contenidoOpcion.appendChild(
                crearElementoPreview(
                    "span",
                    "",
                    opcion.texto
                )
            );

            elementoOpcion.appendChild(contenidoOpcion);
            opciones.appendChild(elementoOpcion);
        });

        tarjeta.appendChild(opciones);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "respuesta-correcta-preview",
                `Respuesta correcta: ${pregunta.respuestaCorrecta}`
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Explicacion: ${pregunta.explicacion}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

function mostrarPreguntasSeleccionSimpleInversa(preguntas, indiceInicial = 0, limpiar = true) {
    if (limpiar) {
        listaPreguntasPreview.replaceChildren();
    }

    preguntas.forEach((pregunta, indice) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-pregunta-preview";

        const encabezado = document.createElement("div");
        encabezado.className = "encabezado-pregunta-preview";

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "numero-pregunta-preview",
                String(indiceInicial + indice + 1)
            )
        );

        encabezado.appendChild(
            crearElementoPreview(
                "span",
                "tipo-pregunta-preview",
                "SELECCIóN SIMPLE INVERSA"
            )
        );

        tarjeta.appendChild(encabezado);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "enunciado-pregunta-preview",
                pregunta.enunciado
            )
        );

        const opciones = document.createElement("div");
        opciones.className = "opciones-pregunta-preview";

        pregunta.opciones.forEach(opcion => {
            const elementoOpcion = document.createElement("div");
            elementoOpcion.className = "opcion-pregunta-preview";

            if (opcion.esCorrecta) {
                elementoOpcion.classList.add("opcion-correcta-preview");
            }

            elementoOpcion.appendChild(
                crearElementoPreview(
                    "span",
                    "marcador-opcion-preview",
                    opcion.letra
                )
            );

            const contenidoOpcion = document.createElement("div");

            contenidoOpcion.appendChild(
                crearElementoPreview(
                    "span",
                    "",
                    opcion.texto
                )
            );

            if (opcion.explicacion) {
                contenidoOpcion.appendChild(
                    crearElementoPreview(
                        "p",
                        "explicacion-opcion-preview",
                        opcion.explicacion
                    )
                );
            }

            elementoOpcion.appendChild(contenidoOpcion);
            opciones.appendChild(elementoOpcion);
        });

        tarjeta.appendChild(opciones);

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "respuesta-correcta-preview",
                `Concepto correcto: ${pregunta.respuestaCorrecta}`
            )
        );

        tarjeta.appendChild(
            crearElementoPreview(
                "p",
                "explicacion-correcta-preview",
                `Justificación: ${pregunta.explicacionCorrecta}`
            )
        );

        listaPreguntasPreview.appendChild(tarjeta);
    });

    estadoVistaPrevia.hidden = preguntas.length > 0;
}

    return {
        mostrarPreguntasCompletacion,
        mostrarPreguntasSeleccionUnica,
        mostrarPreguntasSeleccionMultiple,
        mostrarPreguntasVerdaderoFalso,
        mostrarPreguntasRespuestaCorta,
        mostrarPreguntasDesarrollo,
        mostrarPreguntasCompletacionOpciones,
        mostrarPreguntasSeleccionSimpleInversa
    };
}