"use strict";

function prepararPreguntaEstudiante(documento) {
    const datos = documento.data();
    const contenido = datos.pregunta || {};

    const tipo = String(datos.tipo)
        .toLowerCase()
        .replace(/_/g, "-");

    let pregunta;

    switch (tipo) {
        case "seleccion-unica":
        case "seleccion-simple-inversa":
        case "seleccion-multiple":
        case "completacion-opciones":
            pregunta = {
                enunciado: contenido.enunciado,
                opciones: Array.isArray(contenido.opciones)
                    ? contenido.opciones.map(opcion => ({
                        id: opcion.id,
                        letra: opcion.letra,
                        texto: opcion.texto
                    }))
                    : []
            };
            break;

        case "verdadero-falso":
            pregunta = {
                enunciado: contenido.enunciado
            };
            break;

        case "respuesta-corta":
        case "desarrollo":
            pregunta = {
                pregunta: contenido.pregunta
            };
            break;

        case "completacion-escritura":
            pregunta = {
                enunciado: contenido.enunciado,
                espacios: Array.isArray(contenido.espacios)
                    ? contenido.espacios.map(espacio => ({
                        numero: espacio.numero
                    }))
                    : []
            };
            break;

        default:
            throw new Error(
                `Tipo de pregunta no reconocido: ${datos.tipo}`
            );
    }

    return {
        id: documento.id,
        orden: datos.orden,
        numeroOriginal: datos.numeroOriginal,
        tipo: datos.tipo,
        pregunta
    };
}

module.exports = {
    prepararPreguntaEstudiante
};
