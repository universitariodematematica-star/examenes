export function agregarDetallePregunta(contenido, titulo, valor) {
    if (valor === undefined || valor === null || valor === "") {
        return;
    }

    const linea = document.createElement("p");
    linea.className = "pregunta-seleccion-detalle";

    const etiqueta = document.createElement("strong");
    etiqueta.textContent = `${titulo}: `;

    const texto = document.createElement("span");
    texto.textContent = Array.isArray(valor)
        ? valor.join(", ")
        : String(valor);

    linea.append(etiqueta, texto);
    contenido.appendChild(linea);
}

export function mostrarInformacionPregunta(contenido, pregunta) {
    const datos = pregunta.pregunta || {};
    const opciones = datos.opciones;

    if (Array.isArray(opciones) && opciones.length > 0) {
        const bloque = document.createElement("div");
        bloque.className = "pregunta-seleccion-alternativas";

        const titulo = document.createElement("strong");
        titulo.textContent = "Alternativas:";
        bloque.appendChild(titulo);

        for (const opcion of opciones) {
            const linea = document.createElement("p");

            const letra = opcion.letra ? `${opcion.letra}. ` : "";
            const texto = opcion.texto ?? String(opcion);

            linea.textContent = letra + texto;

            if (opcion.esCorrecta === true) {
                linea.textContent += " — Respuesta correcta";
                linea.classList.add("pregunta-alternativa-correcta");
            }

            if (opcion.explicacion) {
                linea.textContent += ` | ${opcion.explicacion}`;
            }

            bloque.appendChild(linea);
        }

        contenido.appendChild(bloque);
    }

    agregarDetallePregunta(contenido, "Respuesta correcta", datos.respuestaCorrecta);
    agregarDetallePregunta(contenido, "Respuestas correctas", datos.respuestasCorrectas);

    if (datos.respuestaEsperada) {
        agregarDetallePregunta(contenido, "Respuesta esperada", datos.respuestaEsperada);
    }

    if (Array.isArray(datos.respuestasEquivalentes)) {
        agregarDetallePregunta(contenido, "Respuestas equivalentes", datos.respuestasEquivalentes);
    }

    if (Array.isArray(datos.espacios)) {
        for (const espacio of datos.espacios) {
            agregarDetallePregunta(
                contenido,
                `Espacio ${espacio.numero}: respuesta esperada`,
                espacio.respuestaEsperada
            );

            agregarDetallePregunta(
                contenido,
                `Espacio ${espacio.numero}: respuestas equivalentes`,
                espacio.respuestasEquivalentes
            );
        }
    }

    agregarDetallePregunta(
        contenido,
        "Explicación",
        datos.explicacionCorrecta || datos.explicacion
    );

    agregarDetallePregunta(contenido, "Explicación para verdadero", datos.explicacionVerdadero);
    agregarDetallePregunta(contenido, "Explicación para falso", datos.explicacionFalso);
    agregarDetallePregunta(contenido, "Criterio de evaluación", datos.criterioEvaluacion);
    agregarDetallePregunta(contenido, "Criterios de evaluación", datos.criteriosEvaluacion);
}
