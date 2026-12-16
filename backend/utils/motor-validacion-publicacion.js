function esNumeroPositivo(valor) {
    return typeof valor === "number" &&
        Number.isFinite(valor) &&
        valor > 0;
}

function validarListaIds(lista, idsActivos, nombre, cantidadEsperada) {
    if (!Array.isArray(lista)) {
        return [`La configuración debe contener la lista de ${nombre}.`];
    }

    const errores = [];

    if (cantidadEsperada !== null && lista.length !== cantidadEsperada) {
        errores.push(`La lista de ${nombre} debe contener exactamente ${cantidadEsperada} preguntas.`);
    }

    if (new Set(lista).size !== lista.length) {
        errores.push(`La lista de ${nombre} contiene preguntas repetidas.`);
    }

    for (const id of lista) {
        if (
            typeof id !== "string" ||
            id.trim().length === 0 ||
            id !== id.trim() ||
            !idsActivos.has(id)
        ) {
            errores.push(`La lista de ${nombre} contiene una pregunta inexistente o inactiva.`);
            break;
        }
    }

    return errores;
}

function validarConfiguracionPublicacion(examen, preguntasActivas) {
    const errores = [];
    const configuracion = examen?.configuracion;

    if (!configuracion || typeof configuracion !== "object" || Array.isArray(configuracion)) {
        return {
            valido: false,
            errores: ["No existe una configuración guardada para este examen."]
        };
    }

    const preguntas = Array.isArray(preguntasActivas) ? preguntasActivas : [];
    const idsActivos = new Set(preguntas.map(pregunta => pregunta.id));
    const cantidadDisponible = idsActivos.size;

    if (!Number.isInteger(configuracion.duracionMinutos) || configuracion.duracionMinutos <= 0) {
        errores.push("La duración por intento debe estar guardada como un entero positivo en minutos.");
    }

    if (typeof configuracion.aleatorizarPreguntas !== "boolean") {
        errores.push("Debes guardar explícitamente si se aleatorizan las preguntas (sí o no).");
    }

    if (typeof configuracion.aleatorizarRespuestas !== "boolean") {
        errores.push("Debes guardar explícitamente si se aleatorizan las respuestas (sí o no).");
    }

    if (cantidadDisponible === 0) {
        errores.push("El examen debe tener al menos una pregunta activa.");
    }

    const seleccion = configuracion.seleccionPreguntas;

    if (!seleccion || typeof seleccion !== "object" || Array.isArray(seleccion)) {
        errores.push("Debes guardar la cantidad y la modalidad de selección de preguntas.");
    } else {
        const cantidad = seleccion.cantidadTotal;
        const modalidades = [
            "aleatoria-fija",
            "aleatoria-estudiante",
            "manual",
            "combinada"
        ];

        if (!Number.isInteger(cantidad) || cantidad <= 0) {
            errores.push("La cantidad de preguntas debe ser un entero positivo.");
        } else if (cantidad > cantidadDisponible) {
            errores.push(`La cantidad configurada (${cantidad}) supera las ${cantidadDisponible} preguntas activas disponibles.`);
        }

        if (!modalidades.includes(seleccion.modalidad)) {
            errores.push("Debes guardar una modalidad válida de selección de preguntas.");
        } else if (Number.isInteger(cantidad) && cantidad > 0 && cantidad <= cantidadDisponible) {
            if (seleccion.modalidad === "aleatoria-fija") {
                errores.push(...validarListaIds(
                    seleccion.preguntasSeleccionadas,
                    idsActivos,
                    "selección aleatoria fija",
                    cantidad
                ));
            }

            if (seleccion.modalidad === "manual") {
                errores.push(...validarListaIds(
                    seleccion.preguntasSeleccionadas,
                    idsActivos,
                    "selección manual",
                    cantidad
                ));
            }

            if (seleccion.modalidad === "combinada") {
                const obligatorias = seleccion.preguntasObligatorias;
                errores.push(...validarListaIds(
                    obligatorias,
                    idsActivos,
                    "preguntas obligatorias",
                    null
                ));

                if (Array.isArray(obligatorias)) {
                    if (obligatorias.length === 0 || obligatorias.length >= cantidad) {
                        errores.push("La modalidad combinada debe tener al menos una pregunta obligatoria y dejar preguntas para el complemento.");
                    }
                }

                if (!["fija", "por-estudiante"].includes(seleccion.modalidadCombinada)) {
                    errores.push("Debes guardar una modalidad combinada válida: fija o por estudiante.");
                } else if (seleccion.modalidadCombinada === "fija") {
                    const complementarias = seleccion.preguntasComplementarias;
                    const cantidadComplementaria = cantidad - (
                        Array.isArray(obligatorias) ? obligatorias.length : 0
                    );

                    errores.push(...validarListaIds(
                        complementarias,
                        idsActivos,
                        "preguntas complementarias",
                        cantidadComplementaria
                    ));

                    if (Array.isArray(obligatorias) && Array.isArray(complementarias)) {
                        const interseccion = complementarias.some(id => obligatorias.includes(id));
                        if (interseccion) {
                            errores.push("Las preguntas complementarias no pueden repetir preguntas obligatorias.");
                        }
                    }
                }
            }
        }
    }

    const puntuacion = configuracion.puntuacion;

    if (!puntuacion || typeof puntuacion !== "object" || Array.isArray(puntuacion)) {
        errores.push("Debes guardar la puntuación máxima y la modalidad de puntuación.");
    } else {
        if (!esNumeroPositivo(puntuacion.puntuacionMaxima)) {
            errores.push("La puntuación máxima del examen debe ser un número positivo.");
        }

        if (!["uniforme", "individual"].includes(puntuacion.modalidad)) {
            errores.push("Debes guardar una modalidad de puntuación válida: uniforme o individual.");
        } else if (puntuacion.modalidad === "uniforme") {
            if (!esNumeroPositivo(puntuacion.valorUniforme)) {
                errores.push("El valor uniforme por pregunta debe ser un número positivo.");
            }
        } else {
            const valores = puntuacion.valoresIndividuales;

            if (!valores || typeof valores !== "object" || Array.isArray(valores)) {
                errores.push("Debes guardar una puntuación individual para cada pregunta activa.");
            } else {
                const idsConfigurados = Object.keys(valores);
                const idsFaltantes = [...idsActivos].filter(id =>
                    !Object.prototype.hasOwnProperty.call(valores, id)
                );
                const idsAdicionales = idsConfigurados.filter(id => !idsActivos.has(id));

                if (idsFaltantes.length > 0) {
                    errores.push(`Falta asignar puntuación individual a ${idsFaltantes.length} pregunta(s) activa(s).`);
                }

                if (idsAdicionales.length > 0) {
                    errores.push("La puntuación individual contiene preguntas que no están activas en el banco.");
                }

                for (const id of idsActivos) {
                    if (!esNumeroPositivo(valores[id])) {
                        errores.push("Cada pregunta activa debe tener una puntuación individual numérica y positiva.");
                        break;
                    }
                }
            }
        }
    }

    return {
        valido: errores.length === 0,
        errores
    };
}

module.exports = {
    validarConfiguracionPublicacion
};
