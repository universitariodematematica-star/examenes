export function crearMotorTiempoAleatorizacion({
    selectorCampo,
    selectorExamen,
    obtenerToken,
    API,
    alDetectarCambio
}) {
    const formulario = document.getElementById("formulario-configuracion");
    const duracionMinutosInput = document.getElementById("duracion-minutos");
    const aleatorizarPreguntasInput = document.getElementById("aleatorizar-preguntas");
    const aleatorizarRespuestasInput = document.getElementById("aleatorizar-respuestas");
    const botonGuardar = document.getElementById("guardar-disponibilidad");
    const estadoDisponibilidad = document.getElementById("estado-disponibilidad");
    const formularioAleatorizacion = document.getElementById("formulario-aleatorizacion");
    const botonGuardarAleatorizacion = document.getElementById("guardar-aleatorizacion");
    const estadoAleatorizacion = document.getElementById("estado-aleatorizacion");

    function mostrarEstadoDisponibilidad(mensaje) {
        estadoDisponibilidad.textContent = mensaje;
        estadoDisponibilidad.classList.toggle("estado-guardado", mensaje === "Guardado");
        estadoDisponibilidad.classList.toggle("estado-pendiente", mensaje !== "" && mensaje !== "Guardado");
    }

    function mostrarEstadoAleatorizacion(mensaje) {
        estadoAleatorizacion.textContent = mensaje;
        estadoAleatorizacion.classList.toggle("estado-guardado", mensaje === "Guardado");
        estadoAleatorizacion.classList.toggle("estado-pendiente", mensaje !== "" && mensaje !== "Guardado");
    }

    function limpiar() {
        duracionMinutosInput.value = "";
        aleatorizarPreguntasInput.checked = false;
        aleatorizarRespuestasInput.checked = false;
        mostrarEstadoDisponibilidad("");
        mostrarEstadoAleatorizacion("");
    }

    function cargar(configuracion) {
        if (!configuracion) return;

        duracionMinutosInput.value = configuracion.duracionMinutos ?? "";
        aleatorizarPreguntasInput.checked = configuracion.aleatorizarPreguntas ?? false;
        aleatorizarRespuestasInput.checked = configuracion.aleatorizarRespuestas ?? false;

        mostrarEstadoDisponibilidad("Guardado");
        mostrarEstadoAleatorizacion("Guardado");
    }

    function mostrarError(mensaje) {
        mostrarEstadoDisponibilidad("Error al cargar: " + mensaje);
        mostrarEstadoAleatorizacion("Error al cargar: " + mensaje);
    }

    duracionMinutosInput.addEventListener("input", () => {
        mostrarEstadoDisponibilidad("Cambios sin guardar");
        alDetectarCambio?.("duracion", "Duración por intento");
    });

    [
        aleatorizarPreguntasInput,
        aleatorizarRespuestasInput
    ].forEach((elemento) => {
        elemento.addEventListener("change", () => {
            mostrarEstadoAleatorizacion("Cambios sin guardar");
            alDetectarCambio?.("aleatorizacion", "Aleatorización de preguntas y respuestas");
        });
    });

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const campoEstudioId = selectorCampo.value;
        const examenId = selectorExamen.value;

        if (!campoEstudioId || !examenId) {
            mostrarEstadoDisponibilidad("Primero selecciona un campo de estudio y un examen.");
            return;
        }

        const duracionMinutos = Number(duracionMinutosInput.value);

        if (
            !Number.isInteger(duracionMinutos) ||
            duracionMinutos < 1
        ) {
            mostrarEstadoDisponibilidad("La duración debe ser un entero positivo en minutos.");
            return;
        }

        botonGuardar.disabled = true;
        mostrarEstadoDisponibilidad("Guardando...");

        try {
            const token = await obtenerToken();

            const respuesta = await fetch(
                `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion`,
                {
                    method: "PATCH",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        duracionMinutos
                    })
                }
            );

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "No se pudo guardar la disponibilidad.");
            }

            mostrarEstadoDisponibilidad("Guardado");
            document.dispatchEvent(new CustomEvent("examen-configuracion-guardada", {
                detail: {
                    campoEstudioId,
                    examenId,
                    estado: datos.estado,
                    cambioConfiguracion: datos.cambioConfiguracion,
                    seccion: "duracion"
                }
            }));

        } catch (error) {
            console.error("Error al guardar la disponibilidad:", error);
            mostrarEstadoDisponibilidad("Error al guardar: " + error.message);
        } finally {
            botonGuardar.disabled = false;
        }
    });

    formularioAleatorizacion.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const campoEstudioId = selectorCampo.value;
        const examenId = selectorExamen.value;

        if (!campoEstudioId || !examenId) {
            mostrarEstadoAleatorizacion("Primero selecciona un campo de estudio y un examen.");
            return;
        }

        botonGuardarAleatorizacion.disabled = true;
        mostrarEstadoAleatorizacion("Guardando...");

        try {
            const token = await obtenerToken();

            const respuesta = await fetch(
                `${API}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes/${encodeURIComponent(examenId)}/configuracion/aleatorizacion`,
                {
                    method: "PATCH",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        aleatorizarPreguntas: aleatorizarPreguntasInput.checked,
                        aleatorizarRespuestas: aleatorizarRespuestasInput.checked
                    })
                }
            );

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "No se pudo guardar la aleatorización.");
            }

            mostrarEstadoAleatorizacion("Guardado");
            document.dispatchEvent(new CustomEvent("examen-configuracion-guardada", {
                detail: {
                    campoEstudioId,
                    examenId,
                    estado: datos.estado,
                    cambioConfiguracion: datos.cambioConfiguracion,
                    seccion: "aleatorizacion"
                }
            }));

        } catch (error) {
            console.error("Error al guardar la aleatorización:", error);
            mostrarEstadoAleatorizacion("Error al guardar: " + error.message);
        } finally {
            botonGuardarAleatorizacion.disabled = false;
        }
    });

    return {
        limpiar,
        cargar,
        mostrarError
    };
}