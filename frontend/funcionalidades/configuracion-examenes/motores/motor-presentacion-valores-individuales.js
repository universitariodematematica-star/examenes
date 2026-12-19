export function crearPresentacionValoresIndividuales({
    contenedorValoresIndividuales,
    obtenerModalidadPuntuacion,
    obtenerPreguntasDisponibles,
    valoresIndividualesPreguntas,
    mostrarInformacionPregunta,
    mostrarEstadoPuntuacion,
    alDetectarCambio
}) {
    return function renderizarValoresIndividuales() {
        const modalidad = obtenerModalidadPuntuacion();

        contenedorValoresIndividuales.replaceChildren();
        contenedorValoresIndividuales.hidden = modalidad !== "individual";

        if (modalidad !== "individual") {
            return;
        }

        const preguntasDisponibles = obtenerPreguntasDisponibles();

        if (preguntasDisponibles.length === 0) {
            const mensaje = document.createElement("p");
            mensaje.textContent = "No hay preguntas activas disponibles.";
            contenedorValoresIndividuales.appendChild(mensaje);
            return;
        }

        const encabezado = document.createElement("h4");
        encabezado.textContent = "Valor individual de cada pregunta";
        contenedorValoresIndividuales.appendChild(encabezado);

        for (const pregunta of preguntasDisponibles) {
            const grupo = document.createElement("div");
            grupo.className = "campo";

            const etiqueta = document.createElement("label");
            etiqueta.textContent = `Pregunta ${pregunta.numeroOriginal}: ${
                pregunta.pregunta?.enunciado ||
                pregunta.pregunta?.pregunta ||
                "Sin enunciado"
            }`;

            const entrada = document.createElement("input");
            entrada.type = "number";
            entrada.min = "0.01";
            entrada.step = "0.01";
            entrada.required = true;
            entrada.dataset.preguntaId = pregunta.id;
            entrada.value = valoresIndividualesPreguntas.get(pregunta.id) ?? "";
            entrada.placeholder = "Valor en puntos";

            entrada.addEventListener("input", () => {
                valoresIndividualesPreguntas.set(pregunta.id, entrada.value);
                mostrarEstadoPuntuacion("Cambios sin guardar");
                alDetectarCambio?.();
            });

            etiqueta.appendChild(entrada);
            grupo.appendChild(etiqueta);

            const detallesPregunta = document.createElement("div");
            detallesPregunta.className = "pregunta-seleccion-contenido";

            mostrarInformacionPregunta(detallesPregunta, pregunta);

            grupo.appendChild(detallesPregunta);
            contenedorValoresIndividuales.appendChild(grupo);
        }
    };
}
