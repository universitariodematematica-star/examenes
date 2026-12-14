import { seleccionarMejorCalificacion } from "./motor-seleccion-mejor-calificacion.js";
export function renderizarResultados(ciclosActuales, dependencias) {
    const {
        consolidarFilasPorEstudiante,
        estadoCalificacion,
        formatoNumero,
        escapar,
        totalEstudiantes,
        totalIntentos: elementoTotalIntentos,
        totalPendientes: elementoTotalPendientes,
        resumenResultados,
        contenedorTabla,
        estadoResultados,
        cuerpoResultados
    } = dependencias;
    const filasConsolidadas = consolidarFilasPorEstudiante(ciclosActuales);
    const filasFiltradas = filasConsolidadas;

    let totalIntentos = 0;
    let totalPendientes = 0;
    filasConsolidadas.forEach(fila => {
        totalIntentos += fila.intentos.length;
        fila.intentos.forEach(intento => {
            if (intento.calificacion && estadoCalificacion(intento.calificacion).clase.includes("pendiente")) totalPendientes++;
        });
    });

    totalEstudiantes.textContent = filasConsolidadas.length;
    elementoTotalIntentos.textContent = totalIntentos;
    elementoTotalPendientes.textContent = totalPendientes;
    resumenResultados.hidden = false;

    if (filasFiltradas.length === 0) {
        contenedorTabla.hidden = true;
        estadoResultados.hidden = false;
        estadoResultados.innerHTML = "<p>Todavía no hay estudiantes con intentos registrados en este examen.</p>";
        return;
    }

    estadoResultados.hidden = true;
    contenedorTabla.hidden = false;
    cuerpoResultados.innerHTML = filasFiltradas.map(fila => {
        const intentos = fila.intentos || [];
        const ultimo = intentos.length ? intentos[intentos.length - 1] : null;
        const resultadoCalificacion = seleccionarMejorCalificacion(
            intentos,
            ciclosActuales,
            { estadoCalificacion, formatoNumero }
        );
        const { calificacion, estado, nota } = resultadoCalificacion;        const botones = intentos.length ? intentos.map((intento, idx) =>
            "<button type=\"button\" class=\"boton-detalle\" data-ciclo-id=\"" + escapar(intento.cicloId || "") + "\" data-intento-id=\"" + escapar(intento.id) + "\">" + escapar(idx + 1) + "</button>"
        ).join(" ") : "Sin intentos";
        const nombreVisible = ([fila.apellidoEstudiante, fila.nombreEstudiante].filter(Boolean).join(" ").trim() || fila.nombreCompleto || "Estudiante");
        return "<tr><td>" + escapar(nombreVisible) + "</td>" +
            "<td>" + escapar(fila.nombreGrupo || "—") + "</td>" +
            "<td>" + botones + "</td>" +
            "<td>" + nota + "</td>" +
            "<td><span class=\"estado-etiqueta" + estado.clase + "\">" + estado.texto + "</span></td>" +
            "<td" + (intentos.some(i => i.estado === "perdido_conexion") ? " class=\"celda-alerta-conexion\"" : "") + ">" + (intentos.some(i => i.estado === "perdido_conexion") ? "Sí" : "No") + "</td>" +
            "<td>" + (ultimo ? "Último: " + escapar(ultimo.estado) : "—") + "</td></tr>";
    }).join("");
}

