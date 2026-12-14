import { formatearValorPropiedad } from "./motor-propiedades-examen.js";
function obtenerLetraOpcion(opcion, indice) {
    if (opcion && typeof opcion === "object" && typeof opcion.letra === "string" && opcion.letra.trim()) {
        return opcion.letra.trim().toUpperCase();
    }
    return String.fromCharCode(65 + indice);
}

function obtenerTextoOpcion(opcion, indice) {
    if (typeof opcion === "string") return opcion;
    if (opcion && typeof opcion === "object") {
        return opcion.texto ?? opcion.valor ?? opcion.label ?? opcion.enunciado ?? `Opción ${indice + 1}`;
    }
    return String(opcion ?? "");
}

function esOpcionCorrecta(opcion, indice, letra, textoOpcion, datosPregunta) {
    if (opcion && typeof opcion === "object") {
        if (opcion.esCorrecta === true || opcion.correcta === true) return true;
        if (typeof opcion.id === "string" && opcion.id.trim()) {
            const idOp = opcion.id.trim();
            if (typeof datosPregunta?.respuestaCorrectaId === "string" && datosPregunta.respuestaCorrectaId.trim() === idOp) {
                return true;
            }
            if (Array.isArray(datosPregunta?.respuestasCorrectasIds) && datosPregunta.respuestasCorrectasIds.includes(idOp)) {
                return true;
            }
        }
    }

    const candidatos = [];
    const fuentes = [
        datosPregunta?.respuestaCorrecta,
        datosPregunta?.respuestasCorrectas,
        datosPregunta?.opcionesCorrectas,
        datosPregunta?.correcta
    ];

    for (const fuente of fuentes) {
        if (fuente === undefined || fuente === null) continue;
        if (Array.isArray(fuente)) {
            fuente.forEach((v) => candidatos.push(v));
        } else {
            candidatos.push(fuente);
        }
    }

    for (const cand of candidatos) {
        if (typeof cand === "number" && cand === indice) return true;
        const strCand = String(cand).trim();
        if (!strCand) continue;
        if (strCand.toUpperCase() === letra.toUpperCase()) return true;
        if (strCand === String(indice) || strCand === String(indice + 1)) return true;
        if (strCand.toLowerCase() === String(textoOpcion).trim().toLowerCase()) return true;
    }

    return false;
}

function obtenerResumenRespuestaPregunta(tipoNorm, datosPregunta, marcadasCorrectas) {
    if (marcadasCorrectas.length > 0) {
        return `Respuesta(s) correcta(s): ${marcadasCorrectas.join(" | ")}`;
    }

    if (tipoNorm === "verdadero-falso") {
        const resp = datosPregunta?.respuestaCorrecta ? String(datosPregunta.respuestaCorrecta).toUpperCase() : "No especificada";
        const expV = datosPregunta?.explicacionVerdadero ? ` | Explicación VERDADERO: ${datosPregunta.explicacionVerdadero}` : "";
        const expF = datosPregunta?.explicacionFalso ? ` | Explicación FALSO: ${datosPregunta.explicacionFalso}` : "";
        return `Respuesta correcta: ${resp}${expV}${expF}`;
    }

    if (tipoNorm === "respuesta-corta") {
        const partes = [];
        if (datosPregunta?.respuestaEsperada) partes.push(`Respuesta esperada: ${datosPregunta.respuestaEsperada}`);
        if (datosPregunta?.respuestasEquivalentes) partes.push(`Equivalentes: ${datosPregunta.respuestasEquivalentes}`);
        if (datosPregunta?.criterioEvaluacion) partes.push(`Criterio: ${datosPregunta.criterioEvaluacion}`);
        return partes.length > 0 ? partes.join(" | ") : "Respuesta esperada: No especificada";
    }

    const raw =
        datosPregunta?.respuestaCorrecta ??
        datosPregunta?.respuestasCorrectas ??
        datosPregunta?.respuestaEsperada ??
        datosPregunta?.respuestaCorrectaId ??
        datosPregunta?.respuestasCorrectasIds;

    if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) {
        return "Respuesta correcta: No especificada";
    }

    return `Respuesta correcta: ${formatearValorPropiedad(raw)}`;
}

export function mostrarPreguntas(preguntasData, listaPreguntas, estadoPreguntas) {
    if (!listaPreguntas || !estadoPreguntas) return;
    listaPreguntas.replaceChildren();

    console.debug("[AdministracionExamenes] preguntasData:", preguntasData);

    const preguntas = Array.isArray(preguntasData?.preguntas) ? preguntasData.preguntas : [];
    const totalReportado = Number(preguntasData?.totalPreguntas);

    if (preguntas.length === 0) {
        estadoPreguntas.textContent = Number.isFinite(totalReportado) && totalReportado > 0
            ? `El servidor reporta ${totalReportado} pregunta(s), pero el arreglo preguntas vino vacío.`
            : "Este examen no tiene preguntas activas registradas.";
        return;
    }

    estadoPreguntas.textContent = `Mostrando ${preguntas.length} pregunta(s) cargada(s).`;

    preguntas.forEach((item, idx) => {
        try {
            const datosP = item?.pregunta && typeof item.pregunta === "object" ? item.pregunta : item || {};
            const tipoEtiqueta = item?.tipo || datosP?.tipo || "Sin tipo";
            const tipoNorm = String(tipoEtiqueta).trim().toLowerCase().replace(/_/g, "-");

            const enunciado =
                datosP.enunciado ??
                datosP.texto ??
                datosP.pregunta ??
                item?.enunciado ??
                "Sin enunciado";

            const tarjeta = document.createElement("article");
            tarjeta.className = "tarjeta-pregunta";

            const cabecera = document.createElement("div");
            cabecera.className = "cabecera-pregunta";

            const botonToggle = document.createElement("button");
            botonToggle.type = "button";
            botonToggle.className = "boton-toggle-pregunta";
            botonToggle.setAttribute("aria-expanded", "true");

            const numMostrado = item?.numeroOriginal ?? idx + 1;
            botonToggle.textContent = `▾ Pregunta #${numMostrado}`;

            const derecha = document.createElement("div");
            derecha.className = "meta-pregunta-derecha";

            const tipoSpan = document.createElement("span");
            tipoSpan.className = "insignia-tipo-pregunta";
            tipoSpan.textContent = tipoEtiqueta;
            derecha.appendChild(tipoSpan);

            cabecera.append(botonToggle, derecha);

            const cuerpoColapsable = document.createElement("div");
            cuerpoColapsable.className = "detalle-pregunta-colapsable";

            const pEnunciado = document.createElement("p");
            pEnunciado.className = "enunciado-pregunta";
            pEnunciado.textContent = String(enunciado);
            cuerpoColapsable.appendChild(pEnunciado);

            const opciones = Array.isArray(datosP.opciones) ? datosP.opciones : [];
            const marcadasCorrectas = [];

            if (opciones.length > 0) {
                const ul = document.createElement("ul");
                ul.className = "lista-opciones";

                opciones.forEach((op, opIdx) => {
                    const letra = obtenerLetraOpcion(op, opIdx);
                    const textoOp = obtenerTextoOpcion(op, opIdx);
                    const correcta = esOpcionCorrecta(op, opIdx, letra, textoOp, datosP);

                    const li = document.createElement("li");
                    li.className = correcta ? "opcion-item opcion-correcta" : "opcion-item";

                    const spanTexto = document.createElement("span");
                    spanTexto.textContent = `${letra}) ${textoOp}`;
                    li.appendChild(spanTexto);

                    if (correcta) {
                        marcadasCorrectas.push(`${letra}) ${textoOp}`);
                        const badge = document.createElement("span");
                        badge.className = "etiqueta-correcta";
                        badge.textContent = "Correcta";
                        li.appendChild(badge);
                    }

                    ul.appendChild(li);
                });

                cuerpoColapsable.appendChild(ul);
            }

            const pCorrecta = document.createElement("p");
            pCorrecta.className = "respuesta-resumen";
            pCorrecta.textContent = obtenerResumenRespuestaPregunta(tipoNorm, datosP, marcadasCorrectas);
            cuerpoColapsable.appendChild(pCorrecta);

            botonToggle.addEventListener("click", () => {
                const estaAbierta = !cuerpoColapsable.hidden;
                cuerpoColapsable.hidden = estaAbierta;
                botonToggle.setAttribute("aria-expanded", String(!estaAbierta));
                botonToggle.textContent = `${estaAbierta ? "▸" : "▾"} Pregunta #${numMostrado}`;
            });

            tarjeta.append(cabecera, cuerpoColapsable);
            listaPreguntas.appendChild(tarjeta);
        } catch (errPregunta) {
            console.error(`Error renderizando pregunta índice ${idx}:`, errPregunta, item);
        }
    });
}

