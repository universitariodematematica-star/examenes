export function crearMotorCatalogos({
    apiFetch,
    setEstado,
    resetSelector,
    resetCascadaIntentos,
    selectAlumno,
    selectIntentosAlumno,
    selectCampo,
    selectCampoExamen,
    selectExamen
}) {
    let examenesCache = [];

    async function cargarCatalogos() {
        try {
            setEstado("Cargando alumnos, campos de estudio y exámenes...");

            const [dataAlumnos, dataCampos] = await Promise.all([
                apiFetch("/api/docente/estudiantes"),
                apiFetch("/api/docente/examenes/campos-estudio")
            ]);

            const alumnos = Array.isArray(dataAlumnos.estudiantes)
                ? dataAlumnos.estudiantes
                : [];

            const campos = Array.isArray(dataCampos.campos)
                ? dataCampos.campos
                : [];

            if (selectAlumno) {
                selectAlumno.innerHTML = '<option value="">Selecciona un alumno...</option>';

                for (const a of alumnos) {
                    const opt = document.createElement("option");
                    const nombre = [a.nombre, a.apellido].filter(Boolean).join(" ");

                    opt.value = a.uid || a.id || "";
                    opt.textContent = a.correo
                        ? (nombre + " (" + a.correo + ")")
                        : nombre;

                    selectAlumno.appendChild(opt);
                }
            }

            if (selectIntentosAlumno) {
                selectIntentosAlumno.innerHTML = '<option value="">Selecciona un alumno...</option>';

                for (const a of alumnos) {
                    const opt = document.createElement("option");
                    const nombre = [a.nombre, a.apellido].filter(Boolean).join(" ");

                    opt.value = a.uid || a.id || "";
                    opt.textContent = a.correo
                        ? (nombre + " (" + a.correo + ")")
                        : nombre;

                    selectIntentosAlumno.appendChild(opt);
                }
            }

            resetCascadaIntentos(2);

            for (const selectorCampo of [selectCampo, selectCampoExamen]) {
                if (!selectorCampo) continue;

                selectorCampo.innerHTML = '<option value="">Selecciona un campo de estudio...</option>';

                for (const c of campos) {
                    const opt = document.createElement("option");
                    opt.value = c.id;
                    opt.textContent = c.nombre;
                    selectorCampo.appendChild(opt);
                }
            }

            const examenesPorCampo = await Promise.all(
                campos.map(async (campo) => {
                    const respuesta = await apiFetch(
                        "/api/docente/examenes/campos-estudio/" +
                        encodeURIComponent(campo.id) +
                        "/examenes"
                    );

                    const examenes = Array.isArray(respuesta.examenes)
                        ? respuesta.examenes
                        : [];

                    return examenes.map((ex) => ({
                        ...ex,
                        campoEstudioId: campo.id,
                        campoNombre: campo.nombre
                    }));
                })
            );

            examenesCache = examenesPorCampo.flat();

            resetSelector(
                selectExamen,
                "Selecciona primero un campo de estudio...",
                true
            );

            setEstado("Catálogos cargados. Listo para operar.");
        } catch (err) {
            setEstado(err.message || "Error al cargar catálogos.", true);
        }
    }

    function actualizarExamenesPorCampo(campoId) {
        campoId = campoId || "";

        resetSelector(
            selectExamen,
            campoId ? "Selecciona un examen..." : "Selecciona primero un campo de estudio...",
            !campoId
        );

        if (!campoId || !selectExamen) return;

        const examenesFiltrados = examenesCache.filter(
            (ex) => ex.campoEstudioId === campoId
        );

        if (examenesFiltrados.length === 0) {
            resetSelector(selectExamen, "Este campo no tiene exámenes.", true);
            return;
        }

        for (const ex of examenesFiltrados) {
            const opt = document.createElement("option");
            opt.value = ex.id;
            opt.dataset.campoId = ex.campoEstudioId;
            opt.textContent = ex.nombre;
            selectExamen.appendChild(opt);
        }

        selectExamen.disabled = false;
    }

    return {
        cargarCatalogos,
        actualizarExamenesPorCampo
    };
}