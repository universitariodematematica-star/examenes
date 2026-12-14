function mezclar(elementos) {
    const resultado = [...elementos];

    for (let i = resultado.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [resultado[i], resultado[j]] = [
            resultado[j],
            resultado[i]
        ];
    }

    return resultado;
}

function obtenerPreguntasSeleccionadas(configuracion, idsActivos) {
    const seleccion = configuracion.seleccionPreguntas;

    if (!seleccion || !Array.isArray(idsActivos)) {
        throw new Error("La selecciÒ³n de preguntas no estÒ¡ configurada.");
    }

    const cantidadTotal = seleccion.cantidadTotal;
    const modalidad = seleccion.modalidad;

    if (
        !Number.isInteger(cantidadTotal) ||
        cantidadTotal < 1 ||
        cantidadTotal > idsActivos.length
    ) {
        throw new Error("La cantidad de preguntas configurada no es vÒ¡lida.");
    }

    let seleccionados = [];

    if (
        modalidad === "aleatoria-fija" ||
        modalidad === "manual"
    ) {
        seleccionados = seleccion.preguntasSeleccionadas;

    } else if (modalidad === "aleatoria-estudiante") {
        seleccionados = mezclar(idsActivos).slice(0, cantidadTotal);

    } else if (modalidad === "combinada") {
        const obligatorias = seleccion.preguntasObligatorias;

        if (
            !Array.isArray(obligatorias) ||
            obligatorias.length === 0
        ) {
            throw new Error("Las preguntas obligatorias no estÒ¡n configuradas.");
        }

        if (seleccion.modalidadCombinada === "fija") {
            if (!Array.isArray(seleccion.preguntasComplementarias)) {
                throw new Error("Las preguntas complementarias no estÒ¡n configuradas.");
            }

            seleccionados = [
                ...obligatorias,
                ...seleccion.preguntasComplementarias
            ];

        } else if (seleccion.modalidadCombinada === "por-estudiante") {
            const disponibles = idsActivos.filter(
                id => !obligatorias.includes(id)
            );

            const cantidadComplementarias =
                cantidadTotal - obligatorias.length;

            seleccionados = [
                ...obligatorias,
                ...mezclar(disponibles).slice(0, cantidadComplementarias)
            ];

        } else {
            throw new Error("La modalidad combinada no es vÒ¡lida.");
        }

    } else {
        throw new Error("La modalidad de selecciÒ³n no es vÒ¡lida.");
    }

    if (
        !Array.isArray(seleccionados) ||
        seleccionados.length !== cantidadTotal ||
        new Set(seleccionados).size !== seleccionados.length ||
        !seleccionados.every(id => idsActivos.includes(id))
    ) {
        throw new Error("La selecciÒ³n de preguntas contiene datos no vÒ¡lidos.");
    }

    if (configuracion.aleatorizarPreguntas === true) {
        seleccionados = mezclar(seleccionados);
    }

    return seleccionados;
}

function aleatorizarOpciones(opciones) {
    return mezclar(opciones).map((opcion, indice) => ({
        ...opcion,
        letra: opciones[indice].letra
    }));
}

module.exports = {
    mezclar,
    obtenerPreguntasSeleccionadas,
    aleatorizarOpciones
};