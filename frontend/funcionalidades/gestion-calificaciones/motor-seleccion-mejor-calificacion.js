export function seleccionarMejorCalificacion(intentos, ciclosActuales, dependencias) {
    const { estadoCalificacion, formatoNumero } = dependencias;

    const intentosCerrados = intentos.filter(intento =>
        ["entregado", "vencido", "perdido_conexion"].includes(intento.estado)
    );

    const intentosConCalificacion = intentosCerrados.filter(intento =>
        intento.calificacion && intento.calificacion.resumen
    );

    const mejorIntento = intentosConCalificacion.reduce((mejor, intento) => {
        if (!mejor) return intento;

        const puntuacionActual =
            Number(intento.calificacion.resumen.puntuacionObtenidaProvisional) || 0;
        const mejorPuntuacion =
            Number(mejor.calificacion.resumen.puntuacionObtenidaProvisional) || 0;

        return puntuacionActual > mejorPuntuacion ? intento : mejor;
    }, null);

    const calificacion = mejorIntento?.calificacion || null;
    const resumen = calificacion?.resumen || {};

    const cicloMaximo = ciclosActuales.find(ciclo =>
        ciclo.cicloId === (mejorIntento?.cicloId || intentosCerrados[0]?.cicloId)
    );

    const puntuacionMaxima =
        resumen.puntuacionMaxima ?? cicloMaximo?.puntuacionMaxima ?? null;

    const puntuacionObtenida = calificacion
        ? Number(resumen.puntuacionObtenidaProvisional) || 0
        : 0;

    const estado = intentosCerrados.length
        ? (calificacion
            ? estadoCalificacion(calificacion)
            : { texto: "Calificación 0", clase: " estado-etiqueta--provisional" })
        : { texto: "En curso", clase: "" };

    const nota = intentosCerrados.length
        ? formatoNumero(puntuacionObtenida) + " / " +
            (puntuacionMaxima !== null ? formatoNumero(puntuacionMaxima) : "—")
        : "—";

    return { calificacion, estado, nota };
}
