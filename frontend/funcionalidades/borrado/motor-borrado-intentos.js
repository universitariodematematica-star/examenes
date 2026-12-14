export function crearMotorBorradoIntentos({
    selectIntentosAlumno,
    selectIntentosCampo,
    selectIntentosExamen,
    contenedorIntentos,
    checkTodosIntentos,
    btnBorrarIntento,
    resetCascadaIntentos,
    apiFetch,
    setEstado
}) {
    let intentosCache = [];
    let procesando = false;

    function limpiarCache() {
        intentosCache = [];
        if (checkTodosIntentos) {
            checkTodosIntentos.checked = false;
            checkTodosIntentos.indeterminate = false;
            checkTodosIntentos.disabled = true;
        }
    }

    function obtenerCheckboxes() {
        return Array.from(
            contenedorIntentos?.querySelectorAll(
                'input[type="checkbox"][data-intento-id]'
            ) || []
        );
    }

    function actualizarSeleccion() {
        if (procesando) return;

        const checkboxes = obtenerCheckboxes();
        const habilitados = checkboxes.filter(c => !c.disabled);
        const seleccionados = habilitados.filter(c => c.checked);

        if (checkTodosIntentos) {
            checkTodosIntentos.disabled = habilitados.length === 0;
            checkTodosIntentos.checked =
                habilitados.length > 0 &&
                seleccionados.length === habilitados.length;
            checkTodosIntentos.indeterminate =
                seleccionados.length > 0 &&
                seleccionados.length < habilitados.length;
        }

        if (btnBorrarIntento) {
            btnBorrarIntento.disabled = seleccionados.length === 0;
        }
    }

    function mostrarMensaje(mensaje) {
        if (contenedorIntentos) {
            contenedorIntentos.innerHTML = "";
            const parrafo = document.createElement("p");
            parrafo.className = "mensaje-intentos";
            parrafo.textContent = mensaje;
            contenedorIntentos.appendChild(parrafo);
        }
    }

    function renderizarIntentos() {
        if (!contenedorIntentos) return;

        contenedorIntentos.innerHTML = "";

        for (const intento of intentosCache) {
            const fila = document.createElement("div");
            fila.className = intento.eliminable
                ? "intento-fila intento-eliminable"
                : "intento-fila intento-protegido";

            const etiqueta = document.createElement("label");
            etiqueta.className = "intento-opcion";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.dataset.intentoId = intento.id;
            checkbox.dataset.cicloId = intento.cicloId;
            checkbox.disabled = !intento.eliminable;
            checkbox.addEventListener("change", actualizarSeleccion);

            const texto = document.createElement("span");
            texto.className = "intento-etiqueta";
            texto.textContent = intento.etiqueta || intento.id;

            etiqueta.appendChild(checkbox);
            etiqueta.appendChild(texto);
            fila.appendChild(etiqueta);

            if (!intento.eliminable) {
                const motivo = document.createElement("span");
                motivo.className = "intento-motivo";
                motivo.textContent =
                    intento.motivoNoEliminable || "No eliminable";
                fila.appendChild(motivo);
            }

            contenedorIntentos.appendChild(fila);
        }

        actualizarSeleccion();
    }

    async function cargarIntentos(uid, campoId, examenId) {
        const data = await apiFetch(
            "/api/docente/borrado/intentos-opciones?estudianteUid=" +
            encodeURIComponent(uid) +
            "&campoEstudioId=" +
            encodeURIComponent(campoId) +
            "&examenId=" +
            encodeURIComponent(examenId)
        );

        intentosCache = Array.isArray(data.intentos) ? data.intentos : [];

        if (!intentosCache.length) {
            mostrarMensaje(
                "Este alumno no tiene intentos registrados en el examen seleccionado."
            );
            if (checkTodosIntentos) checkTodosIntentos.disabled = true;
            if (btnBorrarIntento) btnBorrarIntento.disabled = true;
            return;
        }

        renderizarIntentos();

        const cantidadEliminable = intentosCache.filter(
            intento => intento.eliminable
        ).length;

        setEstado(
            "Intentos cargados: " + intentosCache.length +
            ". Eliminables: " + cantidadEliminable +
            ". Protegidos: " + (intentosCache.length - cantidadEliminable) + "."
        );
    }

    selectIntentosAlumno?.addEventListener("change", async () => {
        const uid = selectIntentosAlumno.value || "";
        resetCascadaIntentos(2);
        if (!uid) return;

        try {
            setEstado("Cargando campos de estudio del alumno...");

            const data = await apiFetch(
                "/api/docente/borrado/intentos-opciones?estudianteUid=" +
                encodeURIComponent(uid)
            );

            const campos = Array.isArray(data.campos) ? data.campos : [];

            if (!campos.length) {
                setEstado("El alumno seleccionado no tiene intentos en ningún campo de estudio.");
                return;
            }

            for (const campo of campos) {
                const opt = document.createElement("option");
                opt.value = campo.id;
                opt.textContent = campo.nombre;
                selectIntentosCampo.appendChild(opt);
            }

            selectIntentosCampo.disabled = false;
            setEstado("Campos de estudio cargados. Selecciona uno.");
        } catch (err) {
            setEstado(err.message || "Error al cargar campos del alumno.", true);
        }
    });

    selectIntentosCampo?.addEventListener("change", async () => {
        const uid = selectIntentosAlumno?.value || "";
        const campoId = selectIntentosCampo.value || "";
        resetCascadaIntentos(3);

        if (!uid || !campoId) return;

        try {
            setEstado("Cargando exámenes del alumno en este campo de estudio...");

            const data = await apiFetch(
                "/api/docente/borrado/intentos-opciones?estudianteUid=" +
                encodeURIComponent(uid) +
                "&campoEstudioId=" +
                encodeURIComponent(campoId)
            );

            const examenes = Array.isArray(data.examenes) ? data.examenes : [];

            if (!examenes.length) {
                setEstado("No hay exámenes con intentos para este alumno en el campo seleccionado.");
                return;
            }

            for (const examen of examenes) {
                const opt = document.createElement("option");
                opt.value = examen.id;
                opt.textContent = examen.nombre;
                selectIntentosExamen.appendChild(opt);
            }

            selectIntentosExamen.disabled = false;
            setEstado("Exámenes cargados. Selecciona uno.");
        } catch (err) {
            setEstado(err.message || "Error al cargar exámenes.", true);
        }
    });

    selectIntentosExamen?.addEventListener("change", async () => {
        const uid = selectIntentosAlumno?.value || "";
        const campoId = selectIntentosCampo?.value || "";
        const examenId = selectIntentosExamen.value || "";

        resetCascadaIntentos(4);
        if (!uid || !campoId || !examenId) return;

        try {
            setEstado("Cargando intentos del alumno para este examen...");
            await cargarIntentos(uid, campoId, examenId);
        } catch (err) {
            mostrarMensaje("No se pudieron cargar los intentos.");
            setEstado(err.message || "Error al cargar intentos.", true);
        }
    });

    checkTodosIntentos?.addEventListener("change", () => {
        if (procesando) return;

        for (const checkbox of obtenerCheckboxes()) {
            if (!checkbox.disabled) {
                checkbox.checked = checkTodosIntentos.checked;
            }
        }

        actualizarSeleccion();
    });

    btnBorrarIntento?.addEventListener("click", async () => {
        if (procesando) return;

        const uid = selectIntentosAlumno?.value || "";
        const campoId = selectIntentosCampo?.value || "";
        const examenId = selectIntentosExamen?.value || "";

        const seleccionados = obtenerCheckboxes().filter(
            checkbox => !checkbox.disabled && checkbox.checked
        );

        if (!uid || !campoId || !examenId || !seleccionados.length) {
            return setEstado("Selecciona al menos un intento eliminable.", true);
        }

        const cantidad = seleccionados.length;

        if (!confirm(
            "¿Eliminar permanentemente los " + cantidad +
            " intentos seleccionados? Esta acción no se puede deshacer."
        )) {
            return;
        }

        procesando = true;
        btnBorrarIntento.disabled = true;
        if (checkTodosIntentos) checkTodosIntentos.disabled = true;
        for (const checkbox of obtenerCheckboxes()) {
            checkbox.disabled = true;
        }

        let eliminados = 0;
        const fallidos = [];

        try {
            for (const checkbox of seleccionados) {
                const intentoId = checkbox.dataset.intentoId;
                const cicloId = checkbox.dataset.cicloId;

                try {
                    await apiFetch("/api/docente/borrado/intento", {
                        method: "DELETE",
                        body: JSON.stringify({
                            estudianteUid: uid,
                            campoEstudioId: campoId,
                            examenId,
                            cicloId,
                            intentoId
                        })
                    });
                    eliminados++;
                } catch (err) {
                    fallidos.push({
                        intentoId,
                        mensaje: err.message || "Error desconocido"
                    });
                }
            }

            procesando = false;

            await cargarIntentos(uid, campoId, examenId);

            if (fallidos.length) {
                setEstado(
                    "Eliminados: " + eliminados +
                    ". No eliminados: " + fallidos.length +
                    ". Motivos: " +
                    fallidos.map(f => f.intentoId + ": " + f.mensaje).join(" | "),
                    true
                );
            } else {
                setEstado(
                    "Eliminación masiva completada. Intentos eliminados: " +
                    eliminados + "."
                );
            }
        } catch (err) {
            procesando = false;
            actualizarSeleccion();
            setEstado(
                "Eliminados: " + eliminados +
                ". No se pudo actualizar la lista: " +
                (err.message || "Error desconocido"),
                true
            );
        } finally {
            procesando = false;
            actualizarSeleccion();
        }
    });

    return {
        limpiarCache
    };
}