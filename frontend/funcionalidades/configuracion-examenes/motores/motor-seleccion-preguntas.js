export function crearMotorSeleccionPreguntas({
    selectorCampo,
    selectorExamen,
    obtenerToken,
    API,
    alCargarPreguntas,
    actualizarVisualizacionPuntuacion,
    alDetectarCambio
}) {
    const cantidadPreguntasInput = document.getElementById("cantidad-preguntas");
    const totalPreguntasDisponibles = document.getElementById("total-preguntas-disponibles");
    const contenedorSeleccionManual = document.getElementById("contenedor-seleccion-manual");
    const contenedorSeleccionCombinada = document.getElementById("contenedor-seleccion-combinada");
    const contenedorPreguntasObligatorias = document.getElementById("contenedor-preguntas-obligatorias");
    const estadoSeleccionPreguntas = document.getElementById("estado-seleccion-preguntas");
    const botonGuardar = document.getElementById("guardar-seleccion-preguntas");

    let preguntasDisponibles = [];

    function agregarDetallePregunta(contenido, titulo, valor) {
        if (valor === undefined || valor === null || valor === "") {
            return;
        }

        const linea = document.createElement("p");
        linea.className = "pregunta-seleccion-detalle";

        const etiqueta = document.createElement("strong");
        etiqueta.textContent = `${titulo}: `;

        const texto = document.createElement("span");
        texto.textContent = Array.isArray(valor)
            ? valor.join(", ")
            : String(valor);

        linea.append(etiqueta, texto);
        contenido.appendChild(linea);
    }

    function mostrarInformacionPregunta(contenido, pregunta) {
        const datos = pregunta.pregunta || {};
        const opciones = datos.opciones;

        if (Array.isArray(opciones) && opciones.length > 0) {
            const bloque = document.createElement("div");
            bloque.className = "pregunta-seleccion-alternativas";

            const titulo = document.createElement("strong");
            titulo.textContent = "Alternativas:";
            bloque.appendChild(titulo);

            for (const opcion of opciones) {
                const linea = document.createElement("p");

                const letra = opcion.letra ? `${opcion.letra}. ` : "";
                const texto = opcion.texto ?? String(opcion);

                linea.textContent = letra + texto;

                if (opcion.esCorrecta === true) {
                    linea.textContent += " — Respuesta correcta";
                    linea.classList.add("pregunta-alternativa-correcta");
                }

                if (opcion.explicacion) {
                    linea.textContent += ` | ${opcion.explicacion}`;
                }

                bloque.appendChild(linea);
            }

            contenido.appendChild(bloque);
        }

        agregarDetallePregunta(contenido, "Respuesta correcta", datos.respuestaCorrecta);
        agregarDetallePregunta(contenido, "Respuestas correctas", datos.respuestasCorrectas);

        if (datos.respuestaEsperada) {
            agregarDetallePregunta(contenido, "Respuesta esperada", datos.respuestaEsperada);
        }

        if (Array.isArray(datos.respuestasEquivalentes)) {
            agregarDetallePregunta(contenido, "Respuestas equivalentes", datos.respuestasEquivalentes);
        }

        if (Array.isArray(datos.espacios)) {
            for (const espacio of datos.espacios) {
                agregarDetallePregunta(
                    contenido,
                    `Espacio ${espacio.numero}: respuesta esperada`,
                    espacio.respuestaEsperada
                );

                agregarDetallePregunta(
                    contenido,
                    `Espacio ${espacio.numero}: respuestas equivalentes`,
                    espacio.respuestasEquivalentes
                );
            }
        }

        agregarDetallePregunta(
            contenido,
            "Explicación",
            datos.explicacionCorrecta || datos.explicacion
        );

        agregarDetallePregunta(contenido, "Explicación para verdadero", datos.explicacionVerdadero);
        agregarDetallePregunta(contenido, "Explicación para falso", datos.explicacionFalso);
        agregarDetallePregunta(contenido, "Criterio de evaluación", datos.criterioEvaluacion);
        agregarDetallePregunta(contenido, "Criterios de evaluación", datos.criteriosEvaluacion);
    }

    function actualizarModalidadSeleccion() {
        const modalidad = document.querySelector(
            'input[name="modalidadSeleccion"]:checked'
        )?.value;

        contenedorSeleccionManual.hidden = modalidad !== "manual";
        contenedorSeleccionCombinada.hidden = modalidad !== "combinada";
    }

    function mostrarEstado(mensaje, guardado = false) {
        estadoSeleccionPreguntas.textContent = mensaje;
        estadoSeleccionPreguntas.classList.toggle("estado-guardado", guardado);
        estadoSeleccionPreguntas.classList.toggle(
            "estado-pendiente",
            mensaje !== "" && !guardado
        );
    }

    function crearListaPreguntas(contenedor, titulo, nombreGrupo) {
        contenedor.replaceChildren();

        const encabezado = document.createElement("h4");
        encabezado.textContent = titulo;
        contenedor.appendChild(encabezado);

        for (const pregunta of preguntasDisponibles) {
            const ficha = document.createElement("article");
            ficha.className = "opcion-pregunta-seleccion";

            const casilla = document.createElement("input");
            casilla.type = "checkbox";
            casilla.name = nombreGrupo;
            casilla.value = pregunta.id;
            casilla.dataset.preguntaId = pregunta.id;

            const contenido = document.createElement("div");
            contenido.className = "pregunta-seleccion-contenido";

            const encabezadoPregunta = document.createElement("div");
            encabezadoPregunta.className = "pregunta-seleccion-encabezado";

            const numero = document.createElement("strong");
            numero.textContent = `Pregunta ${pregunta.numeroOriginal}`;

            const etiquetaTipo = document.createElement("span");
            etiquetaTipo.className = "pregunta-seleccion-tipo";

            const tipoOriginal = pregunta.tipo || pregunta.pregunta?.tipo || "Sin tipo";

            const tiposPregunta = {
                "SELECCION_UNICA": "Selección única",
                "seleccion-unica": "Selección única",
                "VERDADERO_FALSO": "Verdadero / Falso",
                "verdadero-falso": "Verdadero / Falso",
                "SELECCION_MULTIPLE": "Selección múltiple",
                "seleccion-multiple": "Selección múltiple",
                "SELECCION_SIMPLE_INVERSA": "Selección simple inversa",
                "seleccion-simple-inversa": "Selección simple inversa",
                "COMPLETACION_OPCIONES": "Completación con opciones",
                "completacion-opciones": "Completación con opciones",
                "COMPLETACION_ESCRITURA": "Completación por escritura",
                "completacion-escritura": "Completación por escritura",
                "RESPUESTA_CORTA": "Respuesta corta",
                "respuesta-corta": "Respuesta corta",
                "DESARROLLO": "Desarrollo",
                "desarrollo": "Desarrollo"
            };

            etiquetaTipo.textContent = tiposPregunta[tipoOriginal] || tipoOriginal;

            const enunciado = document.createElement("p");
            enunciado.className = "pregunta-seleccion-enunciado";
            enunciado.textContent =
                pregunta.pregunta?.enunciado ||
                pregunta.pregunta?.pregunta ||
                "Pregunta sin enunciado";

            encabezadoPregunta.append(numero, etiquetaTipo);
            contenido.append(encabezadoPregunta, enunciado);

            mostrarInformacionPregunta(contenido, pregunta);

            const bloquePuntuacion = document.createElement("div");
            bloquePuntuacion.className = "puntuacion-pregunta";

            const etiquetaPuntuacion = document.createElement("strong");
            etiquetaPuntuacion.textContent = "Puntuación:";

            const textoUniforme = document.createElement("span");
            textoUniforme.className = "puntuacion-valor-uniforme";

            bloquePuntuacion.append(etiquetaPuntuacion, textoUniforme);
            contenido.appendChild(bloquePuntuacion);

            ficha.append(casilla, contenido);
            contenedor.appendChild(ficha);
        }

        actualizarVisualizacionPuntuacion();
    }

    function limpiar() {
        preguntasDisponibles = [];

        cantidadPreguntasInput.value = "";
        cantidadPreguntasInput.removeAttribute("max");

        totalPreguntasDisponibles.textContent = "";

        contenedorSeleccionManual.replaceChildren();
        contenedorPreguntasObligatorias.replaceChildren();

        mostrarEstado("");
        actualizarModalidadSeleccion();
    }

    async function recuperarSeleccion(campoEstudioId, examenId, token) {
        const respuesta = await fetch(
            `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion`,
            {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || "No se pudo recuperar la configuración de selección.");
        }

        const seleccion = datos.configuracion?.seleccionPreguntas;

        if (!seleccion) {
            cantidadPreguntasInput.value = "";

            document.querySelector(
                'input[name="modalidadSeleccion"][value="aleatoria-fija"]'
            ).checked = true;

            document.querySelector(
                'input[name="modalidadCombinada"][value="fija"]'
            ).checked = true;

            actualizarModalidadSeleccion();
            return;
        }

        const modalidadesPermitidas = [
            "aleatoria-fija",
            "aleatoria-estudiante",
            "manual",
            "combinada"
        ];

        const modalidad = modalidadesPermitidas.includes(seleccion.modalidad)
            ? seleccion.modalidad
            : "aleatoria-fija";

        document.querySelector(
            `input[name="modalidadSeleccion"][value="${modalidad}"]`
        ).checked = true;

        const cantidad = Number(seleccion.cantidadTotal);

        cantidadPreguntasInput.value =
            Number.isInteger(cantidad) &&
            cantidad > 0 &&
            cantidad <= preguntasDisponibles.length
                ? String(cantidad)
                : "";

        if (modalidad === "combinada") {
            const submodalidad = ["fija", "por-estudiante"].includes(
                seleccion.modalidadCombinada
            )
                ? seleccion.modalidadCombinada
                : "fija";

            document.querySelector(
                `input[name="modalidadCombinada"][value="${submodalidad}"]`
            ).checked = true;
        }

        if (modalidad === "manual") {
            const idsSeleccionados = new Set(
                Array.isArray(seleccion.preguntasSeleccionadas)
                    ? seleccion.preguntasSeleccionadas.map(String)
                    : []
            );

            document.querySelectorAll(
                'input[name="preguntasSeleccionManual"]'
            ).forEach((casilla) => {
                casilla.checked = idsSeleccionados.has(casilla.value);
            });
        }

        if (modalidad === "combinada") {
            const idsObligatorios = new Set(
                Array.isArray(seleccion.preguntasObligatorias)
                    ? seleccion.preguntasObligatorias.map(String)
                    : []
            );

            document.querySelectorAll(
                'input[name="preguntasObligatorias"]'
            ).forEach((casilla) => {
                casilla.checked = idsObligatorios.has(casilla.value);
            });
        }

        actualizarModalidadSeleccion();
        mostrarEstado("Configuración de selección recuperada.");
    }

    async function cargar() {
        const campoEstudioId = selectorCampo.value;
        const examenId = selectorExamen.value;

        limpiar();

        if (!campoEstudioId || !examenId) {
            return;
        }

        mostrarEstado("Cargando preguntas...");

        try {
            const token = await obtenerToken();

            const respuesta = await fetch(
                `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/preguntas`,
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`
                    }
                }
            );

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "No se pudieron consultar las preguntas.");
            }

            preguntasDisponibles = Array.isArray(datos.preguntas)
                ? datos.preguntas
                : [];

            const total = preguntasDisponibles.length;

            totalPreguntasDisponibles.textContent =
                `Preguntas activas disponibles: ${total}`;

            cantidadPreguntasInput.max = String(total);

            crearListaPreguntas(
                contenedorSeleccionManual,
                "Selecciona las preguntas que integrarán el examen",
                "preguntasSeleccionManual"
            );

            crearListaPreguntas(
                contenedorPreguntasObligatorias,
                "Selecciona las preguntas obligatorias",
                "preguntasObligatorias"
            );

            mostrarEstado(total > 0
                ? "Preguntas cargadas correctamente."
                : "Este examen no tiene preguntas activas disponibles.");

            await recuperarSeleccion(campoEstudioId, examenId, token);
            actualizarModalidadSeleccion();

            if (typeof alCargarPreguntas === "function") {
                alCargarPreguntas();
            }

        } catch (error) {
            console.error("Error al cargar las preguntas:", error);
            mostrarEstado("Error al cargar las preguntas: " + error.message);
        }
    }

    async function guardar() {
        const campoEstudioId = selectorCampo.value;
        const examenId = selectorExamen.value;
        const cantidadTotal = Number(cantidadPreguntasInput.value);
        const modalidad = document.querySelector(
            'input[name="modalidadSeleccion"]:checked'
        )?.value;

        if (!campoEstudioId || !examenId) {
            mostrarEstado("Selecciona un campo de estudio y un examen.");
            return;
        }

        if (
            !Number.isInteger(cantidadTotal) ||
            cantidadTotal <= 0 ||
            cantidadTotal > preguntasDisponibles.length
        ) {
            mostrarEstado("Indica una cantidad válida de preguntas disponibles.");
            return;
        }

        if (!modalidad) {
            mostrarEstado("Selecciona una modalidad.");
            return;
        }

        const configuracion = {
            cantidadTotal,
            modalidad
        };

        if (modalidad === "manual") {
            configuracion.preguntasSeleccionadas = [
                ...document.querySelectorAll(
                    'input[name="preguntasSeleccionManual"]:checked'
                )
            ].map((casilla) => casilla.value);

            if (configuracion.preguntasSeleccionadas.length !== cantidadTotal) {
                mostrarEstado(`Debes seleccionar exactamente ${cantidadTotal} preguntas.`);
                return;
            }
        }

        if (modalidad === "combinada") {
            configuracion.modalidadCombinada = document.querySelector(
                'input[name="modalidadCombinada"]:checked'
            )?.value;

            configuracion.preguntasObligatorias = [
                ...document.querySelectorAll(
                    'input[name="preguntasObligatorias"]:checked'
                )
            ].map((casilla) => casilla.value);

            if (!configuracion.modalidadCombinada) {
                mostrarEstado("Selecciona la modalidad combinada.");
                return;
            }

            if (
                configuracion.preguntasObligatorias.length === 0 ||
                configuracion.preguntasObligatorias.length >= cantidadTotal
            ) {
                mostrarEstado(
                    "Selecciona preguntas obligatorias y deja al menos una para el complemento."
                );
                return;
            }
        }

        mostrarEstado("Guardando...");
        botonGuardar.disabled = true;

        try {
            const token = await obtenerToken();

            const respuesta = await fetch(
                `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion/seleccion-preguntas`,
                {
                    method: "PATCH",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(configuracion)
                }
            );

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "No se pudo guardar la selección.");
            }

            mostrarEstado("Guardado", true);
            document.dispatchEvent(new CustomEvent("examen-configuracion-guardada", {
                detail: {
                    campoEstudioId,
                    examenId,
                    estado: datos.estado,
                    cambioConfiguracion: datos.cambioConfiguracion,
                    seccion: "seleccion-preguntas"
                }
            }));

        } catch (error) {
            console.error("Error al guardar la selección de preguntas:", error);
            mostrarEstado("Error al guardar: " + error.message);
        } finally {
            botonGuardar.disabled = false;
        }
    }

    botonGuardar.addEventListener("click", guardar);

    document.querySelectorAll(
        'input[name="modalidadSeleccion"], input[name="modalidadCombinada"]'
    ).forEach((opcion) => {
        opcion.addEventListener("change", () => {
            actualizarModalidadSeleccion();
            mostrarEstado("Cambios sin guardar");
            alDetectarCambio?.("seleccion-preguntas", "Selección de preguntas");
        });
    });

    cantidadPreguntasInput.addEventListener("input", () => {
        mostrarEstado("Cambios sin guardar");
        alDetectarCambio?.("seleccion-preguntas", "Selección de preguntas");
    });

    [contenedorSeleccionManual, contenedorPreguntasObligatorias].forEach((contenedor) => {
        contenedor.addEventListener("change", (evento) => {
            if (!evento.target?.matches?.('input[type="checkbox"]')) return;

            mostrarEstado("Cambios sin guardar");
            alDetectarCambio?.("seleccion-preguntas", "Selección de preguntas");
        });
    });

    selectorExamen.addEventListener("change", cargar);
    selectorCampo.addEventListener("change", limpiar);

    actualizarModalidadSeleccion();

    return {
        cargar,
        limpiar,
        guardar,
        getPreguntasDisponibles: () => preguntasDisponibles,
        mostrarInformacionPregunta
    };
}