export function formatearEstado(estado) {
    if (estado === "publicado") return "Publicado";
    if (estado === "borrador") return "Borrador";
    return estado || "No disponible";
}

export function formatearModalidadSeleccion(seleccion) {
    if (!seleccion) return "No configurada";

    const modalidades = {
        "aleatoria-fija": "Aleatoria fija: mismo conjunto para todos",
        "aleatoria-estudiante": "Aleatoria diferente por estudiante",
        "manual": "Selección manual",
        "combinada": "Selección combinada"
    };

    let resultado = modalidades[seleccion.modalidad] || "No reconocida";

    if (seleccion.modalidad === "combinada") {
        if (seleccion.modalidadCombinada === "fija") {
            resultado += " (complemento fijo)";
        } else if (seleccion.modalidadCombinada === "por-estudiante") {
            resultado += " (complemento por estudiante)";
        }
    }

    return resultado;
}

export function formatearModalidadPuntuacion(puntuacion) {
    if (!puntuacion) return "No configurada";
    if (puntuacion.modalidad === "uniforme") return "Valor uniforme por pregunta";
    if (puntuacion.modalidad === "individual") return "Valor individual por pregunta";
    return "No reconocida";
}

export function formatearValorPropiedad(valor) {
    if (valor === null) return "null";
    if (valor === undefined) return "undefined";
    if (typeof valor === "boolean") return valor ? "true (Sí)" : "false (No)";
    if (typeof valor === "object") {
        try {
            return JSON.stringify(valor, null, 2);
        } catch {
            return String(valor);
        }
    }
    return String(valor);
}

export function mostrarTodasLasPropiedades(metaExamen, configData, preguntasData, contenedorPropiedades) {
    if (!contenedorPropiedades) return;
    contenedorPropiedades.replaceChildren();

    const propiedadesCombinadas = {
        campoEstudioId: metaExamen?.campoEstudioId ?? "",
        campoEstudioNombre: metaExamen?.campoEstudioNombre ?? "",
        examenId: metaExamen?.id ?? "",
        nombre: metaExamen?.nombre || preguntasData?.nombre || "",
        descripcion: preguntasData?.descripcion ?? metaExamen?.descripcion ?? "",
        estado: configData?.estado ?? metaExamen?.estado ?? "",
        totalPreguntasBanco: preguntasData?.totalPreguntas ?? 0,
        configuracion: configData?.configuracion ?? null
    };

    Object.entries(propiedadesCombinadas).forEach(([clave, valor]) => {
        const tarjeta = document.createElement("div");
        tarjeta.className = "tarjeta-propiedad";

        const spanClave = document.createElement("span");
        spanClave.className = "clave-propiedad";
        spanClave.textContent = clave;

        const preValor = document.createElement("pre");
        preValor.className = "valor-propiedad";
        preValor.textContent = formatearValorPropiedad(valor);

        tarjeta.append(spanClave, preValor);
        contenedorPropiedades.appendChild(tarjeta);
    });
}