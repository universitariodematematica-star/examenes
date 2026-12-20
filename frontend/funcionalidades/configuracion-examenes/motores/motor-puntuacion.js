export function crearMotorPuntuacion({
    selectorCampo,
    selectorExamen,
    obtenerToken,
    API,
    obtenerPreguntasDisponibles,
    mostrarInformacionPregunta,
    actualizarVisualizacionPuntuacion,
    alDetectarCambio
}) {
    const formularioPuntuacion = document.getElementById("formulario-puntuacion");
    const puntuacionMaximaInput = document.getElementById("puntuacion-maxima");
    const valorPreguntaInput = document.getElementById("valor-pregunta");
    const contenedorValoresIndividuales = document.getElementById("contenedor-valores-individuales");
    const botonGuardarPuntuacion = document.getElementById("guardar-puntuacion");
    const estadoPuntuacion = document.getElementById("estado-puntuacion");

    const valoresIndividualesPreguntas = new Map();
    let preguntasDisponiblesPuntuacion = [];
    let solicitudPreguntas = 0;

    function mostrarEstadoPuntuacion(mensaje) {
        estadoPuntuacion.textContent = mensaje;
        estadoPuntuacion.classList.toggle("estado-guardado", mensaje === "Guardado");
        estadoPuntuacion.classList.toggle(
            "estado-pendiente",
            mensaje !== "" && mensaje !== "Guardado"
        );
    }

    function obtenerModalidadPuntuacion() {
        return document.querySelector(
            'input[name="modalidadPuntuacion"]:checked'
        )?.value || "uniforme";
    }

    function renderizarValoresIndividuales() {
        const modalidad = obtenerModalidadPuntuacion();

        contenedorValoresIndividuales.replaceChildren();
        contenedorValoresIndividuales.hidden = modalidad !== "individual";

        if (modalidad !== "individual") {
            return;
        }

        const preguntasDisponibles = preguntasDisponiblesPuntuacion;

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
    }

    async function cargarPuntuacion() {
        const campoEstudioId = selectorCampo.value;
        const examenId = selectorExamen.value;

        puntuacionMaximaInput.value = "";
        valorPreguntaInput.value = "";
        document.getElementById("puntuacion-uniforme").checked = true;
        valoresIndividualesPreguntas.clear();
        preguntasDisponiblesPuntuacion = [];
        const solicitudActual = ++solicitudPreguntas;
        renderizarValoresIndividuales();
        actualizarVisualizacionPuntuacion();
        mostrarEstadoPuntuacion("");

        if (!campoEstudioId || !examenId) {
            return;
        }

        mostrarEstadoPuntuacion("Cargando...");

        try {
            const token = await obtenerToken();

            const [resultadoPreguntas, resultadoConfiguracion] = await Promise.allSettled([
                fetch(
                    `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/preguntas`,
                    { method: "GET", headers: { "Authorization": `Bearer ${token}` } }
                ),
                fetch(
                    `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion`,
                    { method: "GET", headers: { "Authorization": `Bearer ${token}` } }
                )
            ]);

            if (
                solicitudActual !== solicitudPreguntas ||
                selectorCampo.value !== campoEstudioId ||
                selectorExamen.value !== examenId
            ) {
                return;
            }

            if (resultadoPreguntas.status !== "fulfilled") {
                throw resultadoPreguntas.reason;
            }

            const respuestaPreguntas = resultadoPreguntas.value;
            const datosPreguntas = await respuestaPreguntas.json();

            if (!respuestaPreguntas.ok) {
                throw new Error(datosPreguntas.error || "No se pudieron cargar las preguntas para asignar puntuaciones.");
            }

            preguntasDisponiblesPuntuacion = Array.isArray(datosPreguntas.preguntas)
                ? datosPreguntas.preguntas
                : [];

            let errorConfiguracion = null;
            let datos = null;

            if (resultadoConfiguracion.status === "fulfilled") {
                try {
                    datos = await resultadoConfiguracion.value.json();
                    if (!resultadoConfiguracion.value.ok) {
                        throw new Error(datos.error || "No se pudo consultar la puntuación.");
                    }
                } catch (error) {
                    errorConfiguracion = error;
                }
            } else {
                errorConfiguracion = resultadoConfiguracion.reason;
            }

            if (!errorConfiguracion) {
                const puntuacion = datos.configuracion?.puntuacion;

                if (puntuacion) {
                    puntuacionMaximaInput.value = puntuacion.puntuacionMaxima ?? "";

                    const opcionModalidad = document.querySelector(
                        `input[name="modalidadPuntuacion"][value="${puntuacion.modalidad}"]`
                    );

                    if (opcionModalidad) {
                        opcionModalidad.checked = true;
                    }

                    valorPreguntaInput.value = puntuacion.modalidad === "uniforme"
                        ? puntuacion.valorUniforme ?? ""
                        : "";

                    for (const [preguntaId, valor] of Object.entries(
                        puntuacion.valoresIndividuales || {}
                    )) {
                        valoresIndividualesPreguntas.set(preguntaId, String(valor));
                    }

                    mostrarEstadoPuntuacion("Guardado");
                } else {
                    mostrarEstadoPuntuacion("");
                }
            } else {
                console.error("Error al cargar la configuración de puntuación:", errorConfiguracion);
                mostrarEstadoPuntuacion(
                    "Preguntas cargadas, pero no se pudo consultar la puntuación: " +
                    errorConfiguracion.message
                );
            }

            renderizarValoresIndividuales();
            actualizarVisualizacionPuntuacion();

        } catch (error) {
            console.error("Error al cargar la puntuacion:", error);
            mostrarEstadoPuntuacion("Error al cargar: " + error.message);
        }
    }

    selectorExamen.addEventListener("change", cargarPuntuacion);

    document.querySelectorAll('input[name="modalidadPuntuacion"]').forEach((opcion) => {
        opcion.addEventListener("change", () => {
            renderizarValoresIndividuales();
            actualizarVisualizacionPuntuacion();
            mostrarEstadoPuntuacion("Cambios sin guardar");
            alDetectarCambio?.();
        });
    });

    puntuacionMaximaInput.addEventListener("input", () => {
        mostrarEstadoPuntuacion("Cambios sin guardar");
        alDetectarCambio?.();
    });

    valorPreguntaInput.addEventListener("input", () => {
        mostrarEstadoPuntuacion("Cambios sin guardar");
        alDetectarCambio?.();
    });

    formularioPuntuacion.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const campoEstudioId = selectorCampo.value;
        const examenId = selectorExamen.value;
        const puntuacionMaxima = Number(puntuacionMaximaInput.value);
        const modalidad = obtenerModalidadPuntuacion();

        if (!campoEstudioId || !examenId) {
            mostrarEstadoPuntuacion("Primero selecciona un campo de estudio y un examen.");
            return;
        }

        if (!Number.isFinite(puntuacionMaxima) || puntuacionMaxima <= 0) {
            mostrarEstadoPuntuacion("La puntuacion maxima debe ser un numero positivo.");
            return;
        }

        let valorUniforme = null;
        let valoresIndividuales = {};

        if (modalidad === "uniforme") {
            valorUniforme = Number(valorPreguntaInput.value);

            if (!Number.isFinite(valorUniforme) || valorUniforme <= 0) {
                mostrarEstadoPuntuacion("El valor por pregunta debe ser un numero positivo.");
                return;
            }
        } else {
            const preguntasDisponibles = preguntasDisponiblesPuntuacion;

            if (preguntasDisponibles.length === 0) {
                mostrarEstadoPuntuacion("No hay preguntas activas para asignar puntuaciones.");
                return;
            }

            for (const pregunta of preguntasDisponibles) {
                const valor = Number(valoresIndividualesPreguntas.get(pregunta.id));

                if (!Number.isFinite(valor) || valor <= 0) {
                    mostrarEstadoPuntuacion(
                        `Asigna un valor positivo a la pregunta ${pregunta.numeroOriginal}.`
                    );
                    return;
                }

                valoresIndividuales[pregunta.id] = valor;
            }
        }

        const puntuacion = {
            puntuacionMaxima,
            modalidad,
            valorUniforme,
            valoresIndividuales
        };

        botonGuardarPuntuacion.disabled = true;
        mostrarEstadoPuntuacion("Guardando...");

        try {
            const token = await obtenerToken();

            const respuesta = await fetch(
                `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion/puntuacion`,
                {
                    method: "PATCH",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(puntuacion)
                }
            );

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "No se pudo guardar la puntuacion.");
            }

            mostrarEstadoPuntuacion("Guardado");
            actualizarVisualizacionPuntuacion();
            document.dispatchEvent(new CustomEvent("examen-configuracion-guardada", {
                detail: {
                    campoEstudioId,
                    examenId,
                    estado: datos.estado,
                    cambioConfiguracion: datos.cambioConfiguracion
                }
            }));

        } catch (error) {
            console.error("Error al guardar la puntuacion:", error);
            mostrarEstadoPuntuacion("Error al guardar: " + error.message);
        } finally {
            botonGuardarPuntuacion.disabled = false;
        }
    });

    return {
        cargar: cargarPuntuacion,
        renderizarValoresIndividuales
    };
}