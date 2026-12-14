export function asignarIdentificadoresOpciones(pregunta) {
    if (!pregunta || !Array.isArray(pregunta.opciones)) {
        return pregunta;
    }

    if (pregunta.opciones.length === 0) {
        throw new Error("La pregunta no contiene opciones.");
    }

    const letrasVistas = new Set();
    const identificadoresVistos = new Set();
    const idsPorLetra = new Map();

    const opciones = pregunta.opciones.map((opcion, indice) => {
        if (!opcion || typeof opcion !== "object" || Array.isArray(opcion)) {
            throw new Error(`La opción ${indice + 1} no es válida.`);
        }

        if (typeof opcion.letra !== "string" || !opcion.letra.trim()) {
            throw new Error(`La opción ${indice + 1} no tiene una letra válida.`);
        }

        const letra = opcion.letra.trim().toUpperCase();

        if (letrasVistas.has(letra)) {
            throw new Error(`La letra "${letra}" está repetida.`);
        }

        letrasVistas.add(letra);

        let id = opcion.id;

        if (id == null) {
            if (!globalThis.crypto?.randomUUID) {
                throw new Error(
                    "El navegador no permite generar identificadores UUID."
                );
            }

            do {
                id = globalThis.crypto.randomUUID();
            } while (identificadoresVistos.has(id));
        } else if (typeof id !== "string" || !id.trim()) {
            throw new Error(`La opción "${letra}" tiene un identificador inválido.`);
        }

        if (identificadoresVistos.has(id)) {
            throw new Error(`El identificador "${id}" está duplicado.`);
        }

        identificadoresVistos.add(id);
        idsPorLetra.set(letra, id);

        return {
            ...opcion,
            id
        };
    });

    const preguntaActualizada = {
        ...pregunta,
        opciones
    };

    if (pregunta.respuestaCorrecta !== undefined) {
        if (typeof pregunta.respuestaCorrecta !== "string") {
            throw new Error("La respuesta correcta debe ser una letra válida.");
        }

        const letra = pregunta.respuestaCorrecta.trim().toUpperCase();
        const id = idsPorLetra.get(letra);

        if (!id) {
            throw new Error(
                `No se encontró la opción correcta "${letra}".`
            );
        }

        preguntaActualizada.respuestaCorrectaId = id;
    }

    if (pregunta.respuestasCorrectas !== undefined) {
        if (
            !Array.isArray(pregunta.respuestasCorrectas) ||
            pregunta.respuestasCorrectas.length === 0
        ) {
            throw new Error("Las respuestas correctas no son válidas.");
        }

        const letrasCorrectas = new Set();

        preguntaActualizada.respuestasCorrectasIds =
            pregunta.respuestasCorrectas.map(valor => {
                if (typeof valor !== "string" || !valor.trim()) {
                    throw new Error("Se encontró una letra de respuesta inválida.");
                }

                const letra = valor.trim().toUpperCase();

                if (letrasCorrectas.has(letra)) {
                    throw new Error(
                        `La respuesta correcta "${letra}" está repetida.`
                    );
                }

                letrasCorrectas.add(letra);

                const id = idsPorLetra.get(letra);

                if (!id) {
                    throw new Error(
                        `No se encontró la opción correcta "${letra}".`
                    );
                }

                return id;
            });
    }

    return preguntaActualizada;
}