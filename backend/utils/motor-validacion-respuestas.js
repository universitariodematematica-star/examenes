"use strict";

function validarRespuestaEstructural(tipoOriginal, contenido, respuesta) {
    const tipo = String(tipoOriginal || "")
        .toLowerCase()
        .replace(/_/g, "-");

    const opciones = Array.isArray(contenido.opciones)
        ? contenido.opciones
        : [];

    const idsOpciones = opciones.map(opcion => opcion?.id);

    const opcionesValidas = (
        idsOpciones.length > 0 &&
        idsOpciones.every(id => typeof id === "string" && id.length > 0) &&
        new Set(idsOpciones).size === idsOpciones.length
    );

    switch (tipo) {
        case "seleccion-unica":
        case "seleccion-simple-inversa":
        case "completacion-opciones":
            if (respuesta === "") return null;

            if (
                !opcionesValidas ||
                typeof respuesta !== "string" ||
                !idsOpciones.includes(respuesta)
            ) {
                return "La respuesta no corresponde a una opción válida.";
            }
            return null;

        case "seleccion-multiple":
            if (
                !opcionesValidas ||
                !Array.isArray(respuesta) ||
                respuesta.length > idsOpciones.length ||
                !respuesta.every(
                    id => typeof id === "string" && idsOpciones.includes(id)
                ) ||
                new Set(respuesta).size !== respuesta.length
            ) {
                return "La selección múltiple contiene opciones no válidas.";
            }
            return null;

        case "verdadero-falso":
            if (
                respuesta !== "" &&
                respuesta !== "verdadero" &&
                respuesta !== "falso"
            ) {
                return "La respuesta debe ser verdadero o falso.";
            }
            return null;

        case "respuesta-corta":
            if (
                typeof respuesta !== "string" ||
                respuesta.length > 10000
            ) {
                return "La respuesta corta debe tener hasta 10.000 caracteres.";
            }
            return null;

        case "desarrollo":
            if (
                typeof respuesta !== "string" ||
                respuesta.length > 50000
            ) {
                return "La respuesta de desarrollo debe tener hasta 50.000 caracteres.";
            }
            return null;

        case "completacion-escritura": {
            if (
                respuesta === null ||
                typeof respuesta !== "object" ||
                Array.isArray(respuesta)
            ) {
                return "La respuesta de completación debe ser un objeto.";
            }

            const espacios = Array.isArray(contenido.espacios)
                ? contenido.espacios
                : [];

            const numerosPermitidos = espacios.map(
                espacio => String(espacio.numero)
            );

            if (
                numerosPermitidos.length === 0 ||
                numerosPermitidos.some(
                    numero => numero === "undefined" || numero === "null"
                ) ||
                new Set(numerosPermitidos).size !== numerosPermitidos.length
            ) {
                return "La configuración de espacios no es válida.";
            }

            if (!Object.keys(respuesta).every(
                clave => numerosPermitidos.includes(clave)
            )) {
                return "La respuesta contiene espacios no pertenecientes a la pregunta.";
            }

            let longitudTotal = 0;

            for (const valor of Object.values(respuesta)) {
                if (typeof valor !== "string") {
                    return "Cada espacio debe contener texto.";
                }
                longitudTotal += valor.length;
            }

            if (longitudTotal > 50000) {
                return "La respuesta supera los 50.000 caracteres.";
            }

            return null;
        }

        default:
            return "El tipo de pregunta no admite respuestas sincronizadas.";
    }
}

module.exports = {
    validarRespuestaEstructural
};
