const test = require("node:test");
const assert = require("node:assert/strict");

const {
    evaluarEstadoIntento
} = require("../utils/motor-evaluacion-estado-intento");

const inicio = new Date("2026-12-18T15:00:00.000Z");
const fin = new Date("2026-12-18T15:40:00.000Z");

function crearIntento(ultimoHeartbeat = inicio) {
    return {
        fechaHoraInicio: inicio,
        fechaHoraFin: fin,
        ultimoHeartbeat
    };
}

test("un intento permanece activo antes de cumplir cinco minutos sin heartbeat", () => {
    const ahora = new Date(inicio.getTime() + 4 * 60 * 1000);

    assert.equal(
        evaluarEstadoIntento(crearIntento(), ahora).estado,
        "en_curso"
    );
});

test("un intento sin heartbeat se pierde al alcanzar cinco minutos", () => {
    const ahora = new Date(inicio.getTime() + 5 * 60 * 1000);

    assert.equal(
        evaluarEstadoIntento(crearIntento(), ahora).estado,
        "perdido_conexion"
    );
});

test("un heartbeat reciente mantiene activo el intento aunque hayan pasado más de cinco minutos desde el inicio", () => {
    const heartbeat = new Date(inicio.getTime() + 4 * 60 * 1000);
    const ahora = new Date(inicio.getTime() + 6 * 60 * 1000);

    assert.equal(
        evaluarEstadoIntento(crearIntento(heartbeat), ahora).estado,
        "en_curso"
    );
});

test("un intento vence por la hora límite aunque su heartbeat sea reciente", () => {
    const heartbeat = new Date(fin.getTime() - 60 * 1000);
    const ahora = new Date(fin.getTime());

    assert.equal(
        evaluarEstadoIntento(crearIntento(heartbeat), ahora).estado,
        "vencido"
    );
});

test("un intento cuyo vencimiento ocurre antes del límite de recuperación no se marca perdido por conexión", () => {
    const fechaFinCercana = new Date(inicio.getTime() + 3 * 60 * 1000);
    const ahora = new Date(fechaFinCercana.getTime());

    const resultado = evaluarEstadoIntento(
        {
            fechaHoraInicio: inicio,
            fechaHoraFin: fechaFinCercana,
            ultimoHeartbeat: inicio
        },
        ahora
    );

    assert.equal(resultado.estado, "vencido");
});

test("rechaza un intento sin fechas válidas", () => {
    const resultado = evaluarEstadoIntento(
        { fechaHoraInicio: "fecha-inválida", fechaHoraFin: fin },
        new Date(inicio.getTime() + 60 * 1000)
    );

    assert.equal(resultado.estado, "fecha_invalida");
});
