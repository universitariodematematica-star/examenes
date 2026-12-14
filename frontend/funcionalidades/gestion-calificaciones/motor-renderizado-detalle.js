export function renderizarFilaPregunta(pregunta, indice, cicloId, intentoId, dependencias) {
    const { escapar, formatoNumero, textoRespuesta } = dependencias;
        const maxPuntaje = Number(pregunta.puntuacionMaxima ?? 0);
        const actualPuntaje = Number(pregunta.puntuacionObtenida ?? 0);
        const pId = pregunta.preguntaId || String(indice);

        let resultadoHtml = "<span class=\"resultado-badge\">No disponible</span>";
        if (pregunta.estadoCorreccion === "corregida_manual") {
            const salioBien = actualPuntaje > 0 || pregunta.correcta === true;
            const iconoEstado = salioBien
                ? "<span class=\"resultado-manual__ok\" aria-label=\"Aprobada\">✓</span>"
                : "<span class=\"resultado-manual__mal\" aria-label=\"Sin puntaje\">✕</span>";
            resultadoHtml = "<span class=\"resultado-badge resultado-manual\">Corregida manualmente " + iconoEstado + "</span>";
        } else if (pregunta.estadoCorreccion === "pendiente_correccion") {
            resultadoHtml = "<span class=\"resultado-badge resultado-pendiente\">Pendiente de corrección</span>";
        } else if (pregunta.correcta === true) {
            resultadoHtml = "<span class=\"resultado-badge resultado-correcta\">Correcta</span>";
        } else if (pregunta.correcta === false) {
            resultadoHtml = "<span class=\"resultado-badge resultado-incorrecta\">Incorrecta</span>";
        } else if (pregunta.estadoCorreccion === "sin_respuesta") {
            resultadoHtml = "<span class=\"resultado-badge resultado-incorrecta\">Sin respuesta</span>";
        } else if (pregunta.estadoCorreccion) {
            resultadoHtml = "<span class=\"resultado-badge\">" + escapar(String(pregunta.estadoCorreccion)) + "</span>";
        }

        const esManual = Boolean(
            pregunta.permiteCorreccionManual ||
            pregunta.estadoCorreccion === "pendiente_correccion" ||
            pregunta.estadoCorreccion === "corregida_manual"
        );

        const celdaPuntuacion = esManual
            ? "<div class=\"correccion-manual-box\" data-pregunta-id=\"" + escapar(pId) + "\">" +
              "<span class=\"correccion-manual-actual\">" + formatoNumero(actualPuntaje) + " / " + formatoNumero(maxPuntaje) + "</span>" +
              "<input type=\"number\" class=\"input-puntaje-manual\" min=\"0\" max=\"" + escapar(String(maxPuntaje)) + "\" step=\"0.25\" value=\"" + escapar(String(actualPuntaje)) + "\" aria-label=\"Puntuación manual pregunta " + escapar(String(pregunta.numeroOriginal ?? indice + 1)) + "\">" +
              "<button type=\"button\" class=\"boton-max-manual\" data-max=\"" + escapar(String(maxPuntaje)) + "\">Máx</button>" +
              "<button type=\"button\" class=\"boton-guardar-manual\" data-ciclo-id=\"" + escapar(cicloId) + "\" data-intento-id=\"" + escapar(intentoId) + "\" data-pregunta-id=\"" + escapar(pId) + "\">Guardar</button>" +
              "</div>"
            : "<span>" + formatoNumero(actualPuntaje) + " / " + formatoNumero(maxPuntaje) + "</span>";

        const enunciadoTexto = (pregunta.enunciado || "").trim();
        const criterioTexto = String(
            pregunta.criterioEvaluacion ??
            pregunta.criteriosEvaluacion ??
            pregunta.criterio ??
            pregunta.rubrica ??
            ""
        ).trim();
        const esperadaHtml = pregunta.respuestaEsperada !== undefined && pregunta.respuestaEsperada !== null && String(pregunta.respuestaEsperada).trim() !== ""
            ? "<div class=\"detalle-pregunta__esperada\"><strong>Esperada:</strong> " + escapar(textoRespuesta(pregunta.respuestaEsperada, pregunta.opciones)) + "</div>"
            : "";
        const respuestaLegible = textoRespuesta(pregunta.respuesta, pregunta.opciones);

        const criterioHtml = criterioTexto
            ? "<div class=\"detalle-pregunta__criterio\"><strong>Criterio de evaluación:</strong> " + escapar(criterioTexto) + "</div>"
            : "";
        const respuestaHtml = "<div class=\"detalle-pregunta__respuesta\"><strong>Respuesta del estudiante:</strong> " + escapar(respuestaLegible) + "</div>";

        const preguntaHtml = enunciadoTexto
            ? "<div class=\"detalle-pregunta__enunciado\">" + escapar(enunciadoTexto) + "</div>" +
              criterioHtml +
              respuestaHtml +
              esperadaHtml
            : criterioHtml + respuestaHtml + esperadaHtml;

        return "<tr><td>" + escapar(pregunta.numeroOriginal ?? indice + 1) + "</td>" +
            "<td>" + preguntaHtml + "</td>" +
            "<td>" + resultadoHtml + "</td>" +
            "<td>" + celdaPuntuacion + "</td></tr>";
}
