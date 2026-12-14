"use strict";

function convertirFecha(valor) {
    if (!valor) return null;

    const fecha = typeof valor.toDate === "function"
        ? valor.toDate()
        : valor instanceof Date
            ? valor
            : new Date(valor);

    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function numeroValido(valor) {
    return typeof valor === "number" && Number.isFinite(valor)
        ? valor
        : null;
}

function tieneCorreccionPendiente(resumen) {
    const estado = resumen.estadoCorreccion;
    const pendientes = numeroValido(resumen.puntuacionPendiente) ??
        numeroValido(resumen.puntuacionManualPendiente) ?? 0;

    return pendientes > 0 ||
        estado === "pendiente" ||
        (resumen.requiereCorreccionManual === true &&
            estado !== "completada");
}

function combinarFechasAsignacion(asignacion, configuracion) {
    const inicioAsignacion = convertirFecha(
        asignacion.fechaHoraInicio
    );
    const inicioConfiguracion = convertirFecha(
        configuracion.fechaHoraInicio
    );

    const finAsignacion = convertirFecha(
        asignacion.fechaHoraFin
    );
    const finConfiguracion = convertirFecha(
        configuracion.fechaHoraFin
    );

    const fechaInicio =
        inicioAsignacion && inicioConfiguracion
            ? new Date(Math.min(
                inicioAsignacion.getTime(),
                inicioConfiguracion.getTime()
            ))
            : inicioAsignacion || inicioConfiguracion;

    const fechaFin =
        finAsignacion && finConfiguracion
            ? new Date(Math.max(
                finAsignacion.getTime(),
                finConfiguracion.getTime()
            ))
            : finConfiguracion || finAsignacion;

    if (
        !fechaInicio ||
        !fechaFin ||
        fechaFin.getTime() <= fechaInicio.getTime()
    ) {
        return null;
    }

    return { fechaInicio, fechaFin };
}

function claveExamen(campoEstudioId, examenId) {
    return `${campoEstudioId}::${examenId}`;
}

function prepararPreguntas(calificacion) {
    return Array.isArray(calificacion.preguntas)
        ? calificacion.preguntas.map((pregunta, indice) => ({
            numero: pregunta.numeroOriginal ?? indice + 1,
            tipo: typeof pregunta.tipo === "string"
                ? pregunta.tipo
                : "",
            clasificacion: typeof pregunta.clasificacion === "string"
                ? pregunta.clasificacion
                : "",
            puntuacionMaxima: numeroValido(
                pregunta.puntuacionMaxima
            ),
            puntuacionObtenida: numeroValido(
                pregunta.puntuacionObtenida
            ),
            estadoCorreccion: typeof pregunta.estadoCorreccion === "string"
                ? pregunta.estadoCorreccion
                : ""
        }))
        : [];
}

module.exports = {
    convertirFecha,
    numeroValido,
    tieneCorreccionPendiente,
    combinarFechasAsignacion,
    claveExamen,
    prepararPreguntas
};