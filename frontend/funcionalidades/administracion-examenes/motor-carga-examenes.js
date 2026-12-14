export function crearMotorCargaExamenes({
    selectorCampo,
    selectorExamen,
    estadoCatalogo,
    estadoDetalle,
    establecerOpcion,
    consultarAPI,
    limpiarDetalle,
    mostrarDetalle,
    cargarResumenBateria
}) {
    let todosExamenesCache = [];
function obtenerExamenSeleccionado() {
    const valorCompuesto = selectorExamen.value;
    if (!valorCompuesto) return null;
    return todosExamenesCache.find((ex) => ex.claveCompuesta === valorCompuesto) || null;
}

function actualizarSelectorExamenes() {
    const campoFiltro = selectorCampo.value;
    const filtrados = campoFiltro
        ? todosExamenesCache.filter((ex) => ex.campoEstudioId === campoFiltro)
        : todosExamenesCache;

    selectorExamen.replaceChildren();

    if (filtrados.length === 0) {
        establecerOpcion(selectorExamen, "", "No hay exámenes disponibles con este filtro");
        selectorExamen.disabled = true;
        return;
    }

    establecerOpcion(selectorExamen, "", "Selecciona un examen");
    filtrados.forEach((ex) => {
        const opcion = document.createElement("option");
        opcion.value = ex.claveCompuesta;
        opcion.textContent = campoFiltro
            ? ex.nombre
            : `${ex.nombre} (${ex.campoEstudioNombre})`;
        selectorExamen.appendChild(opcion);
    });

    selectorExamen.disabled = false;
}

async function cargarCatalogoInicial() {
    establecerOpcion(selectorCampo, "", "Cargando campos de estudio...");
    selectorCampo.disabled = true;

    establecerOpcion(selectorExamen, "", "Cargando exámenes...");
    selectorExamen.disabled = true;

    limpiarDetalle();

    try {
        const datosCampos = await consultarAPI("/campos-estudio");
        const campos = datosCampos.campos || [];

        establecerOpcion(selectorCampo, "", "Todos los campos de estudio");
        for (const campo of campos) {
            const opcion = document.createElement("option");
            opcion.value = campo.id;
            opcion.textContent = campo.nombre;
            selectorCampo.appendChild(opcion);
        }
        selectorCampo.disabled = false;

        const acumulados = [];
        for (const campo of campos) {
            const respExamenes = await consultarAPI(
                `/campos-estudio/${encodeURIComponent(campo.id)}/examenes`
            );
            const lista = respExamenes.examenes || [];
            lista.forEach((ex) => {
                acumulados.push({
                    ...ex,
                    campoEstudioId: campo.id,
                    campoEstudioNombre: campo.nombre,
                    claveCompuesta: `${campo.id}::${ex.id}`
                });
            });
        }

        acumulados.sort((a, b) =>
            String(a.nombre || "").localeCompare(String(b.nombre || ""), "es")
        );

        todosExamenesCache = acumulados;
        actualizarSelectorExamenes();

        estadoCatalogo.textContent = todosExamenesCache.length
            ? `Se encontraron ${todosExamenesCache.length} examen(es) en Firebase.`
            : "Todavía no hay exámenes registrados.";
    } catch (error) {
        console.error("Error al cargar el catálogo de exámenes:", error);
        establecerOpcion(selectorCampo, "", "No se pudieron cargar los campos");
        establecerOpcion(selectorExamen, "", "No se pudieron cargar los exámenes");
        selectorCampo.disabled = true;
        selectorExamen.disabled = true;
        estadoCatalogo.textContent = error.message;
    }
}

async function cargarExamenSeleccionado() {
    const metaExamen = obtenerExamenSeleccionado();
    limpiarDetalle();

    if (!metaExamen) {
        return;
    }

    estadoDetalle.textContent = "Cargando propiedades y preguntas del examen...";

    try {
        const baseRuta = `/campos-estudio/${encodeURIComponent(metaExamen.campoEstudioId)}/examenes/${encodeURIComponent(metaExamen.id)}`;

        const [configData, preguntasData] = await Promise.all([
            consultarAPI(`${baseRuta}/configuracion`),
            consultarAPI(`${baseRuta}/preguntas`)
        ]);

        mostrarDetalle(metaExamen, configData, preguntasData);
        await cargarResumenBateria(metaExamen.campoEstudioId, metaExamen.id);
    } catch (error) {
        console.error("Error al cargar el examen seleccionado:", error);
        estadoDetalle.textContent = error.message;
    }
}


    return {
        obtenerExamenSeleccionado,
        actualizarSelectorExamenes,
        cargarCatalogoInicial,
        cargarExamenSeleccionado
    };
}