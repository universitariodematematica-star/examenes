export function crearMotorAsignacionesGrupos({
    selectorGrupos,
    botonConfirmar,
    obtenerModoAsignacion,
    obtenerIntegrantesActuales,
    obtenerSeleccionados,
    realizarPeticion,
    API_GRUPOS,
    consultarIntegrantes,
    mostrarMensaje,
    actualizarSeleccion
}) {
    async function confirmarAsignacion() {
        const grupoId = selectorGrupos.value;

        if (!grupoId || !obtenerModoAsignacion()) {
            mostrarMensaje(
                "Primero debes seleccionar un grupo y entrar al modo de asignación.",
                "error",
                "asignacion"
            );
            return;
        }

        const integrantesActuales = obtenerIntegrantesActuales();
        const seleccionados = obtenerSeleccionados();

        const uidsParaAsignar = [...seleccionados].filter(
            (uid) => !integrantesActuales.has(uid)
        );

        const uidsParaDesasignar = [...integrantesActuales].filter(
            (uid) => !seleccionados.has(uid)
        );

        if (
            uidsParaAsignar.length === 0 &&
            uidsParaDesasignar.length === 0
        ) {
            return;
        }

        const textoOriginal = botonConfirmar.textContent;

        botonConfirmar.disabled = true;
        botonConfirmar.textContent = "Guardando cambios...";

        let asignacionesGuardadas = false;
        let desasignacionesGuardadas = false;

        try {
            if (uidsParaAsignar.length > 0) {
                await realizarPeticion(
                    `${API_GRUPOS}/${encodeURIComponent(grupoId)}/integrantes`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            uids: uidsParaAsignar
                        })
                    }
                );

                asignacionesGuardadas = true;
            }

            if (uidsParaDesasignar.length > 0) {
                await realizarPeticion(
                    `${API_GRUPOS}/${encodeURIComponent(grupoId)}/integrantes`,
                    {
                        method: "DELETE",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            uids: uidsParaDesasignar
                        })
                    }
                );

                desasignacionesGuardadas = true;
            }

            await consultarIntegrantes(grupoId);

            mostrarMensaje(
                "Los cambios del grupo se guardaron correctamente.",
                "exito",
                "asignacion"
            );

        } catch (error) {
            console.error("Error al guardar los cambios del grupo:", error);

            if (asignacionesGuardadas || desasignacionesGuardadas) {
                await consultarIntegrantes(grupoId, "asignacion");

                mostrarMensaje(
                    `La actualización fue parcial: ${error.message}. Se volvió a consultar el estado del grupo.`,
                    "error",
                    "asignacion"
                );
            } else {
                mostrarMensaje(error.message, "error", "asignacion");
                actualizarSeleccion();
            }

        } finally {
            botonConfirmar.textContent = textoOriginal;
        }
    }

    return { confirmarAsignacion };
}