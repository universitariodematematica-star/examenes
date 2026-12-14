export function normalizarRespuestasNumeradas(texto) {
    if (typeof texto !== "string" || !texto.trim()) {
        return {
            valido: false,
            respuestas: [],
            errores: ["El contenido está vacío."]
        };
    }

    const patron = /Espacio\s+(\d+)\s*:\s*|(?:^|\s)(\d+)\s*[.)]\s*/gi;
    const coincidencias = [...texto.matchAll(patron)];

    if (coincidencias.length === 0) {
        return {
            valido: false,
            respuestas: [],
            errores: ["No se reconoció una numeración válida."]
        };
    }

    const respuestas = coincidencias.map((coincidencia, indice) => {
        const numero = Number(coincidencia[1] || coincidencia[2]);
        const inicio = coincidencia.index + coincidencia[0].length;
        const fin = coincidencias[indice + 1]
            ? coincidencias[indice + 1].index
            : texto.length;

        return {
            numero,
            valor: texto.slice(inicio, fin).trim()
        };
    });

    const errores = [];

    respuestas.forEach((respuesta, indice) => {
        if (respuesta.numero !== indice + 1) {
            errores.push(
                "La numeración debe ser consecutiva, sin saltos ni repeticiones."
            );
        }

        if (!respuesta.valor) {
            errores.push(
                `La respuesta ${respuesta.numero} está vacía.`
            );
        }
    });

    return {
        valido: errores.length === 0,
        respuestas,
        errores
    };
}

export function separarPreguntas(texto) {
    if (typeof texto !== "string" || !texto.trim()) {
        return {
            preguntas: [],
            errores: [{
                numero: 1,
                motivo: "El contenido está vacío o no es texto."
            }]
        };
    }

    const patronTipo = /\[TIPO:\s*([A-Z_]+)\s*\]/g;
    const tipos = [...texto.matchAll(patronTipo)];

    const preguntas = [];
    const errores = [];

    if (tipos.length === 0) {
        return {
            preguntas,
            errores: [{
                numero: 1,
                motivo: "No se encontró ninguna etiqueta de tipo."
            }]
        };
    }

    const contenidoAnterior = texto
        .slice(0, tipos[0].index)
        .trim();

    if (contenidoAnterior) {
        errores.push({
            numero: 0,
            motivo: "Existe contenido antes de la primera pregunta."
        });
    }

    tipos.forEach((coincidencia, indice) => {
        const numero = indice + 1;
        const inicio = coincidencia.index + coincidencia[0].length;
        const fin = tipos[indice + 1]
            ? tipos[indice + 1].index
            : texto.length;

        const segmento = texto.slice(inicio, fin);
        const cierres = [...segmento.matchAll(/\[FIN_PREGUNTA\]/g)];

        if (cierres.length === 0) {
            errores.push({
                numero,
                tipo: coincidencia[1],
                motivo: "Falta la etiqueta [FIN_PREGUNTA]."
            });
            return;
        }

        if (cierres.length > 1) {
            errores.push({
                numero,
                tipo: coincidencia[1],
                motivo: "Se encontraron varios cierres para una misma pregunta."
            });
            return;
        }

        const contenido = segmento.slice(0, cierres[0].index).trim();
        const posterior = segmento
            .slice(cierres[0].index + cierres[0][0].length)
            .trim();

        if (posterior) {
            errores.push({
                numero,
                tipo: coincidencia[1],
                motivo: "Existe contenido fuera del bloque de la pregunta."
            });
            return;
        }

        preguntas.push({
            numero,
            tipo: coincidencia[1],
            contenido
        });
    });

    return {
        preguntas,
        errores
    };
}

export function extraerCamposPregunta(contenido) {
    if (typeof contenido !== "string" || !contenido.trim()) {
        return {
            textoInicial: "",
            campos: {},
            todasLasApariciones: [],
            errores: [{
                campo: "BLOQUE",
                motivo: "El contenido de la pregunta está vacío."
            }]
        };
    }

    const etiquetas = [
        ...contenido.matchAll(/\[([A-Z_]+)\]/g)
    ];

    const textoInicial = etiquetas.length > 0
        ? contenido.slice(0, etiquetas[0].index).trim()
        : contenido.trim();

    const campos = {};
    const todasLasApariciones = [];
    const errores = [];

    if (textoInicial) {
        errores.push({
            campo: "TEXTO_INICIAL",
            motivo: "Existe contenido antes de la primera etiqueta."
        });
    }

    if (etiquetas.length === 0) {
        return {
            textoInicial,
            campos,
            todasLasApariciones,
            errores: [{
                campo: "BLOQUE",
                motivo: "No se encontraron etiquetas de campos."
            }]
        };
    }

    etiquetas.forEach((etiqueta, indice) => {
        const nombre = etiqueta[1];
        const inicio = etiqueta.index + etiqueta[0].length;

        const fin = etiquetas[indice + 1]
            ? etiquetas[indice + 1].index
            : contenido.length;

        const valor = contenido.slice(inicio, fin).trim();

        const aparicion = {
            nombre,
            valor
        };

        todasLasApariciones.push(aparicion);

        if (Object.prototype.hasOwnProperty.call(campos, nombre)) {
            errores.push({
                campo: nombre,
                motivo: "La etiqueta aparece más de una vez."
            });

            return;
        }

        campos[nombre] = valor;
    });

    return {
        textoInicial,
        campos,
        todasLasApariciones,
        errores
    };
}


export function normalizarBloquePreguntas(texto) {
    const separacion = separarPreguntas(texto);

    const preguntas = separacion.preguntas.map(pregunta => {
        const extraccion = extraerCamposPregunta(pregunta.contenido);

        return {
            numero: pregunta.numero,
            tipo: pregunta.tipo,
            campos: extraccion.campos,
            todasLasApariciones: extraccion.todasLasApariciones,
            errores: [
                ...extraccion.errores.map(error => ({
                    campo: error.campo,
                    motivo: error.motivo
                }))
            ]
        };
    });

    return {
        preguntas,
        errores: separacion.errores
    };
}
