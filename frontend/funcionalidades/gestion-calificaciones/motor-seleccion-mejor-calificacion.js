function tieneCorreccionPendiente(resumen = {}) {
    const estado = resumen.estadoCorreccion;
    const puntuacionPendiente = Number.isFinite(Number(resumen.puntuacionPendiente))
        ? Number(resumen.puntuacionPendiente)
        : Number.isFinite(Number(resumen.puntuacionManualPendiente))
            ? Number(resumen.puntuacionManualPendiente)
            : 0;

    return puntuacionPendiente > 0 ||
        estado === "pendiente" ||
        (resumen.requiereCorreccionManual === true && estado !== "completada");
}

export function seleccionarMejorCalificacion(intentos, ciclosActuales, dependencias) {
    const { estadoCalificacion, formatoNumero } = dependencias;

    const estadosCerrados = [
        "entregado",
        "vencido",
        "perdido_conexion",
        "abandonado",
        "salida_pantalla"
    ];

    const intentosCerrados = intentos.filter(intento =>
        estadosCerrados.includes(intento.estado)
    );

    const intentosConCalificacion = intentosCerrados.filter(intento =>
        intento.calificacion && intento.calificacion.resumen
    );

    const intentosEvaluados = intentosConCalificacion.filter(intento =>
        !tieneCorreccionPendiente(intento.calificacion.resumen)
    );

    const mejorIntento = intentosEvaluados.reduce((mejor, intento) => {
        if (!mejor) return intento;

        const puntuacionActual =
            Number(intento.calificacion.resumen.puntuacionObtenidaProvisional) || 0;
        const mejorPuntuacion =
            Number(mejor.calificacion.resumen.puntuacionObtenidaProvisional) || 0;

        return puntuacionActual > mejorPuntuacion ? intento : mejor;
    }, null);

    const intentoPendiente = mejorIntento
        ? null
        : intentosConCalificacion.find(intento =>
            tieneCorreccionPendiente(intento.calificacion.resumen)
        );

    const intentoReferencia = mejorIntento || intentoPendiente ||
        intentosCerrados[0] || null;
    const calificacion = intentoReferencia?.calificacion || null;
    const resumen = calificacion?.resumen || {};

    const cicloMaximo = ciclosActuales.find(ciclo =>
        ciclo.cicloId === (intentoReferencia?.cicloId || intentosCerrados[0]?.cicloId)
    );

    const puntuacionMaxima =
        resumen.puntuacionMaxima ?? cicloMaximo?.puntuacionMaxima ?? null;

    const puntuacionObtenida = mejorIntento
        ? Number(mejorIntento.calificacion.resumen.puntuacionObtenidaProvisional) || 0
        : 0;

    const estado = intentosCerrados.length
        ? (calificacion
            ? estadoCalificacion(calificacion)
            : { texto: "Calificación 0", clase: " estado-etiqueta--provisional" })
        : { texto: "En curso", clase: "" };

    const nota = intentoPendiente && !mejorIntento
        ? "Pendiente / " +
            (puntuacionMaxima !== null ? formatoNumero(puntuacionMaxima) : "—")
        : intentosCerrados.length
            ? formatoNumero(puntuacionObtenida) + " / " +
                (puntuacionMaxima !== null ? formatoNumero(puntuacionMaxima) : "—")
            : "—";

    return { calificacion, estado, nota };
}
