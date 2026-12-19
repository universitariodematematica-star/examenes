import { crearListaPreguntas } from "./motor-presentacion-seleccion-preguntas.js";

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
                "preguntasSeleccionManual",
                preguntasDisponibles,
                actualizarVisualizacionPuntuacion
            );

            crearListaPreguntas(
                contenedorPreguntasObligatorias,
                "Selecciona las preguntas obligatorias",
                "preguntasObligatorias",
                preguntasDisponibles,
                actualizarVisualizacionPuntuacion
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
                    cambioConfiguracion: datos.cambioConfiguracion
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
            alDetectarCambio?.();
        });
    });

    cantidadPreguntasInput.addEventListener("input", () => {
        mostrarEstado("Cambios sin guardar");
        alDetectarCambio?.();
    });

    [contenedorSeleccionManual, contenedorPreguntasObligatorias].forEach((contenedor) => {
        contenedor.addEventListener("change", (evento) => {
            if (!evento.target?.matches?.('input[type="checkbox"]')) return;

            mostrarEstado("Cambios sin guardar");
            alDetectarCambio?.();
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