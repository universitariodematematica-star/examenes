export function crearMotorConsultaGrupos({
    selectorGrupos,
    mensajeSelector,
    descripcionIntegrantes,
    botonConfirmar,
    API_GRUPOS,
    API_ESTUDIANTES,
    realizarPeticion,
    obtenerGruposDisponibles,
    establecerGruposDisponibles,
    obtenerIntegrantesActuales,
    establecerIntegrantesActuales,
    obtenerEstudiantesRegistrados,
    establecerEstudiantesRegistrados,
    incrementarNumeroConsulta,
    obtenerNumeroConsulta,
    cargarSelector,
    entrarModoConsulta,
    entrarModoAsignacion,
    mostrarMensajeTabla,
    mostrarIntegrantes
}) {
    async function consultarIntegrantes(grupoId, modoFinal = "consulta") {
        const consultaActual = incrementarNumeroConsulta();

        entrarModoConsulta();

        if (!grupoId) {
            establecerIntegrantesActuales(new Set());
            establecerEstudiantesRegistrados([]);

            mostrarMensajeTabla(
                "Selecciona un grupo para visualizar sus estudiantes."
            );

            descripcionIntegrantes.textContent =
                "Selecciona un grupo para visualizar sus integrantes.";

            return;
        }

        botonConfirmar.disabled = true;

        mostrarMensajeTabla(
            "Consultando estudiantes e integrantes del grupo..."
        );

        try {
            const [resultadoEstudiantes, resultadoIntegrantes] = await Promise.all([
                realizarPeticion(API_ESTUDIANTES),
                realizarPeticion(
                    `${API_GRUPOS}/${encodeURIComponent(grupoId)}/integrantes`
                )
            ]);

            if (consultaActual !== obtenerNumeroConsulta()) {
                return;
            }

            if (!Array.isArray(resultadoEstudiantes.estudiantes)) {
                throw new Error(
                    "El servidor no devolvió una lista válida de estudiantes."
                );
            }

            if (!Array.isArray(resultadoIntegrantes.estudiantes)) {
                throw new Error(
                    "El servidor no devolvió una lista válida de integrantes."
                );
            }

            establecerEstudiantesRegistrados(
                resultadoEstudiantes.estudiantes
            );

            const integrantes = new Set(
                resultadoIntegrantes.estudiantes.map(
                    (estudiante) => estudiante.uid
                )
            );

            establecerIntegrantesActuales(integrantes);

            descripcionIntegrantes.textContent =
                `${integrantes.size} integrante(s) en este grupo.`;

            if (modoFinal === "asignacion") {
                entrarModoAsignacion();
            } else {
                const estudiantesDelGrupo =
                    obtenerEstudiantesRegistrados().filter(
                        (estudiante) => integrantes.has(estudiante.uid)
                    );

                mostrarIntegrantes(estudiantesDelGrupo);
            }

        } catch (error) {
            if (consultaActual !== obtenerNumeroConsulta()) {
                return;
            }

            console.error(
                "Error al consultar estudiantes del grupo:",
                error
            );

            establecerIntegrantesActuales(new Set());
            establecerEstudiantesRegistrados([]);

            entrarModoConsulta();
            mostrarMensajeTabla(error.message);

            descripcionIntegrantes.textContent =
                "No se pudieron consultar los integrantes del grupo.";
        }
    }

    async function cargarGrupos(grupoSeleccionado = "") {
        const resultado = await realizarPeticion(API_GRUPOS);

        const grupos = resultado.grupos || [];

        establecerGruposDisponibles(grupos);

        cargarSelector(grupos, grupoSeleccionado);
        entrarModoConsulta();

        if (grupos.length === 0) {
            mensajeSelector.textContent =
                "Todavía no hay grupos registrados.";
            mensajeSelector.hidden = false;

            mostrarMensajeTabla(
                "Crea un grupo para comenzar a organizar a tus estudiantes."
            );

            descripcionIntegrantes.textContent =
                "Todavía no hay grupos registrados.";

            return;
        }

        mensajeSelector.textContent = "";
        mensajeSelector.hidden = true;

        if (grupoSeleccionado) {
            await consultarIntegrantes(grupoSeleccionado);
        } else {
            mostrarMensajeTabla(
                "Selecciona un grupo para visualizar sus integrantes."
            );

            descripcionIntegrantes.textContent =
                `${obtenerGruposDisponibles().length} grupo(s) registrado(s).`;
        }
    }

    return {
        cargarGrupos,
        consultarIntegrantes
    };
}