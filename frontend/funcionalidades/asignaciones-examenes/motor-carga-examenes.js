export function crearMotorCargaExamenes(dependencias) {
    const { elementos, API_EXAMENES, realizarPeticion, mostrarMensaje } = dependencias;
    let camposEstudio = [];
    let examenesDisponibles = [];

function establecerOpciones(select, opciones, textoInicial) {
    if (!select) return;

    select.innerHTML = "";

    const inicial = document.createElement("option");
    inicial.value = "";
    inicial.textContent = textoInicial;
    select.appendChild(inicial);

    opciones.forEach(opcion => {
        const elemento = document.createElement("option");
        elemento.value = opcion.id;
        elemento.textContent = opcion.nombre;
        select.appendChild(elemento);
    });
}

async function cargarCamposEstudio() {
    const resultado = await realizarPeticion(
        `${API_EXAMENES}/campos-estudio`
    );

    camposEstudio = resultado.campos || [];

    establecerOpciones(
        elementos.campoEstudio,
        camposEstudio,
        "Selecciona un campo de estudio"
    );

    establecerOpciones(
        elementos.filtroCampo,
        camposEstudio,
        "Todos los campos de estudio"
    );
}

async function obtenerExamenes(campoEstudioId) {
    if (!campoEstudioId) return [];

    const resultado = await realizarPeticion(
        `${API_EXAMENES}/campos-estudio/${encodeURIComponent(campoEstudioId)}/examenes`
    );

    return resultado.examenes || [];
}

async function cargarExamenesParaAsignacion() {
    const campoEstudioId = elementos.campoEstudio.value;

    establecerOpciones(
        elementos.examen,
        [],
        campoEstudioId
            ? "Selecciona un examen publicado"
            : "Primero selecciona un campo de estudio"
    );

    elementos.examen.disabled = true;
    elementos.estadoExamen.textContent = "";

    if (!campoEstudioId) return;

    try {
        const examenes = await obtenerExamenes(campoEstudioId);

        examenesDisponibles = examenes.filter(
            examen => examen.estado === "publicado"
        );

        establecerOpciones(
            elementos.examen,
            examenesDisponibles,
            examenesDisponibles.length
                ? "Selecciona un examen publicado"
                : "No hay exámenes publicados"
        );

        elementos.examen.disabled = examenesDisponibles.length === 0;

        if (examenes.some(examen => examen.estado === "borrador")) {
            elementos.estadoExamen.textContent =
                "Los exémenes en borrador no pueden asignarse.";
        }
    } catch (error) {
        mostrarMensaje(
            elementos.mensajeAsignacion,
            error.message,
            "error"
        );
    }
}

async function cargarExamenesFiltro() {
    const campoEstudioId = elementos.filtroCampo.value;

    establecerOpciones(
        elementos.filtroExamen,
        [],
        "Todos los exámenes"
    );

    try {
        const listas = campoEstudioId
            ? [await obtenerExamenes(campoEstudioId)]
            : await Promise.all(
                camposEstudio.map(campo => obtenerExamenes(campo.id))
            );

        const examenesUnicos = [
            ...new Map(
                listas.flat().map(examen => [examen.id, examen])
            ).values()
        ];

        establecerOpciones(
            elementos.filtroExamen,
            examenesUnicos,
            "Todos los exámenes"
        );
    } catch (error) {
        mostrarMensaje(elementos.mensajeHistorial, error.message, "error");
    }
}



    return {
        cargarCamposEstudio,
        cargarExamenesParaAsignacion,
        cargarExamenesFiltro,
        obtenerCampoEstudio: (id) => camposEstudio.find(item => item.id === id),
        obtenerExamenDisponible: (id) => examenesDisponibles.find(item => item.id === id)
    };
}