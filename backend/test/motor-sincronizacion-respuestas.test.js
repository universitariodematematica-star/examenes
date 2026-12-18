const test = require("node:test");
const assert = require("node:assert/strict");

const {
    evaluarOperacionRespuesta,
    estaDentroGraciaSincronizacion,
    GRACIA_SINCRONIZACION_MS
} = require("../utils/motor-sincronizacion-respuestas");

const operacionOriginal = {
    revisionCliente: 3,
    operacionId: "op-uuid-3",
    respuesta: { texto: "Respuesta A", opciones: ["a", "b"] }
};

const registroGuardado = {
    revisionCliente: 3,
    version: 7,
    ultimaOperacionId: "op-uuid-3",
    respuesta: { opciones: ["a", "b"], texto: "Respuesta A" }
};

test("una repetición idéntica se confirma sin crear una versión nueva", () => {
    assert.deepEqual(
        evaluarOperacionRespuesta(registroGuardado, operacionOriginal),
        { estado: "confirmada", version: 7 }
    );
});

test("la comparación de respuestas no depende del orden de las claves", () => {
    const resultado = evaluarOperacionRespuesta(
        registroGuardado,
        {
            ...operacionOriginal,
            respuesta: { opciones: ["a", "b"], texto: "Respuesta A" }
        }
    );

    assert.deepEqual(resultado, { estado: "confirmada", version: 7 });
});

test("rechaza una operación distinta que reutiliza la misma revisión", () => {
    const resultado = evaluarOperacionRespuesta(
        registroGuardado,
        { ...operacionOriginal, operacionId: "otra-operacion" }
    );

    assert.match(resultado.error, /misma revisión/);
});

test("rechaza reutilizar el mismo identificador con otra revisión", () => {
    const resultado = evaluarOperacionRespuesta(
        registroGuardado,
        { ...operacionOriginal, revisionCliente: 4 }
    );

    assert.match(resultado.error, /otra revisión o contenido/);
});

test("rechaza reutilizar el mismo identificador con otra respuesta", () => {
    const resultado = evaluarOperacionRespuesta(
        registroGuardado,
        {
            ...operacionOriginal,
            respuesta: { texto: "Respuesta manipulada", opciones: ["a", "b"] }
        }
    );

    assert.match(resultado.error, /otra revisión o contenido/);
});

test("una revisión antigua se marca obsoleta y no aumenta la versión", () => {
    const resultado = evaluarOperacionRespuesta(
        registroGuardado,
        {
            revisionCliente: 2,
            operacionId: "operacion-antigua",
            respuesta: { texto: "Versión anterior" }
        }
    );

    assert.deepEqual(resultado, { estado: "obsoleta", version: 7 });
});

test("una revisión nueva sincroniza y aumenta la versión exactamente una vez", () => {
    const resultado = evaluarOperacionRespuesta(
        registroGuardado,
        {
            revisionCliente: 4,
            operacionId: "operacion-nueva",
            respuesta: { texto: "Respuesta B" }
        }
    );

    assert.deepEqual(resultado, { estado: "sincronizada", version: 8 });
});

test("una primera respuesta inicia en la versión uno", () => {
    assert.deepEqual(
        evaluarOperacionRespuesta(null, operacionOriginal),
        { estado: "sincronizada", version: 1 }
    );
});

test("rechaza registros anteriores con control de versiones inválido", () => {
    const resultado = evaluarOperacionRespuesta(
        { ...registroGuardado, version: 0 },
        operacionOriginal
    );

    assert.match(resultado.error, /control de versiones inválido/);
});

test("la gracia acepta exactamente el límite de 15 segundos", () => {
    const fin = new Date("2026-12-18T15:00:00.000Z");
    const limite = new Date(fin.getTime() + GRACIA_SINCRONIZACION_MS);

    assert.equal(estaDentroGraciaSincronizacion(fin, limite), true);
});

test("la gracia rechaza una respuesta un milisegundo después del límite", () => {
    const fin = new Date("2026-12-18T15:00:00.000Z");
    const despues = new Date(
        fin.getTime() + GRACIA_SINCRONIZACION_MS + 1
    );

    assert.equal(estaDentroGraciaSincronizacion(fin, despues), false);
});

test("la gracia rechaza fechas inválidas", () => {
    assert.equal(
        estaDentroGraciaSincronizacion(new Date(NaN), new Date()),
        false
    );
    assert.equal(
        estaDentroGraciaSincronizacion(null, new Date()),
        false
    );
});

test("rechaza revisiones nuevas inválidas antes de decidir una escritura", () => {
    for (const revisionCliente of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
        const resultado = evaluarOperacionRespuesta(
            registroGuardado,
            { ...operacionOriginal, revisionCliente }
        );

        assert.match(resultado.error, /datos de versión inválidos/);
    }
});
