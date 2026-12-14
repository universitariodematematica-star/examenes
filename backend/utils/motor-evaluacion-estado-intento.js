const { convertirFecha } = require("./motor-conversion-fechas");

function evaluarEstadoIntento(datosIntento, ahora) {
    if (
        !datosIntento ||
        !(ahora instanceof Date) ||
        Number.isNaN(ahora.getTime())
    ) {
        return {
            estado: "fecha_invalida",
            motivo: "No se recibieron datos temporales válidos."
        };
    }

    const fechaFin = convertirFecha(datosIntento.fechaHoraFin);
    const fechaHeartbeat = convertirFecha(
        datosIntento.ultimoHeartbeat ?? datosIntento.fechaHoraInicio
    );

    if (!fechaFin || !fechaHeartbeat) {
        return {
            estado: "fecha_invalida",
            motivo: "El intento no tiene fechas válidas."
        };
    }

    const limiteRecuperacion =
        fechaHeartbeat.getTime() + 5 * 60 * 1000;

    // Se determina cuál de los dos plazos ocurre primero.
    // En caso de empate, prevalece el vencimiento del examen.
    if (fechaFin.getTime() <= limiteRecuperacion) {
        if (fechaFin.getTime() <= ahora.getTime()) {
            return {
                estado: "vencido",
                motivo: "Se agotó el tiempo del intento."
            };
        }
    } else if (limiteRecuperacion <= ahora.getTime()) {
        return {
            estado: "perdido_conexion",
            motivo: "Se agotó el plazo de recuperación de conexión."
        };
    }

    return {
        estado: "en_curso",
        motivo: null
    };
}

module.exports = { evaluarEstadoIntento };
