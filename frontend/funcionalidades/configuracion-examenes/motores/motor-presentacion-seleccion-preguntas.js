import { mostrarInformacionPregunta } from "./motor-presentacion-preguntas.js";

export function crearListaPreguntas(contenedor, titulo, nombreGrupo, preguntasDisponibles, actualizarVisualizacionPuntuacion) {
    contenedor.replaceChildren();

    const encabezado = document.createElement("h4");
    encabezado.textContent = titulo;
    contenedor.appendChild(encabezado);

    for (const pregunta of preguntasDisponibles) {
        const ficha = document.createElement("article");
        ficha.className = "opcion-pregunta-seleccion";

        const casilla = document.createElement("input");
        casilla.type = "checkbox";
        casilla.name = nombreGrupo;
        casilla.value = pregunta.id;
        casilla.dataset.preguntaId = pregunta.id;

        const contenido = document.createElement("div");
        contenido.className = "pregunta-seleccion-contenido";

        const encabezadoPregunta = document.createElement("div");
        encabezadoPregunta.className = "pregunta-seleccion-encabezado";

        const numero = document.createElement("strong");
        numero.textContent = `Pregunta ${pregunta.numeroOriginal}`;

        const etiquetaTipo = document.createElement("span");
        etiquetaTipo.className = "pregunta-seleccion-tipo";

        const tipoOriginal = pregunta.tipo || pregunta.pregunta?.tipo || "Sin tipo";

        const tiposPregunta = {
            "SELECCION_UNICA": "Selección única",
            "seleccion-unica": "Selección única",
            "VERDADERO_FALSO": "Verdadero / Falso",
            "verdadero-falso": "Verdadero / Falso",
            "SELECCION_MULTIPLE": "Selección múltiple",
            "seleccion-multiple": "Selección múltiple",
            "SELECCION_SIMPLE_INVERSA": "Selección simple inversa",
            "seleccion-simple-inversa": "Selección simple inversa",
            "COMPLETACION_OPCIONES": "Completación con opciones",
            "completacion-opciones": "Completación con opciones",
            "COMPLETACION_ESCRITURA": "Completación por escritura",
            "completacion-escritura": "Completación por escritura",
            "RESPUESTA_CORTA": "Respuesta corta",
            "respuesta-corta": "Respuesta corta",
            "DESARROLLO": "Desarrollo",
            "desarrollo": "Desarrollo"
        };

        etiquetaTipo.textContent = tiposPregunta[tipoOriginal] || tipoOriginal;

        const enunciado = document.createElement("p");
        enunciado.className = "pregunta-seleccion-enunciado";
        enunciado.textContent =
            pregunta.pregunta?.enunciado ||
            pregunta.pregunta?.pregunta ||
            "Pregunta sin enunciado";

        encabezadoPregunta.append(numero, etiquetaTipo);
        contenido.append(encabezadoPregunta, enunciado);

        mostrarInformacionPregunta(contenido, pregunta);

        const bloquePuntuacion = document.createElement("div");
        bloquePuntuacion.className = "puntuacion-pregunta";

        const etiquetaPuntuacion = document.createElement("strong");
        etiquetaPuntuacion.textContent = "Puntuación:";

        const textoUniforme = document.createElement("span");
        textoUniforme.className = "puntuacion-valor-uniforme";

        bloquePuntuacion.append(etiquetaPuntuacion, textoUniforme);
        contenido.appendChild(bloquePuntuacion);

        ficha.append(casilla, contenido);
        contenedor.appendChild(ficha);
    }

    actualizarVisualizacionPuntuacion();
}

