const test = require("node:test");
const assert = require("node:assert/strict");

const {
    validarConfiguracionPublicacion
} = require("../utils/motor-validacion-publicacion");

const preguntasActivas = [
    { id: "p1" },
    { id: "p2" },
    { id: "p3" },
    { id: "p4" }
];

function crearExamen(overrides = {}) {
    return {
        configuracion: {
            duracionMinutos: 30,
            aleatorizarPreguntas: false,
            aleatorizarRespuestas: true,
            seleccionPreguntas: {
                cantidadTotal: 2,
                modalidad: "aleatoria-fija",
                preguntasSeleccionadas: ["p1", "p2"]
            },
            puntuacion: {
                puntuacionMaxima: 10,
                modalidad: "uniforme",
                valorUniforme: 1,
                valoresIndividuales: {}
            },
            ...overrides
        }
    };
}

function validar(examen) {
    return validarConfiguracionPublicacion(examen, preguntasActivas);
}

test("acepta una configuración completa con selección aleatoria fija", () => {
    const resultado = validar(crearExamen());
    assert.equal(resultado.valido, true);
    assert.deepEqual(resultado.errores, []);
});

test("acepta selección aleatoria por estudiante sin lista fija de preguntas", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 3,
            modalidad: "aleatoria-estudiante"
        }
    });

    assert.equal(validar(examen).valido, true);
});

test("acepta selección manual con la cantidad exacta de preguntas", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 2,
            modalidad: "manual",
            preguntasSeleccionadas: ["p3", "p4"]
        }
    });

    assert.equal(validar(examen).valido, true);
});

test("acepta modalidad combinada fija con obligatorias y complementarias válidas", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 3,
            modalidad: "combinada",
            modalidadCombinada: "fija",
            preguntasObligatorias: ["p1"],
            preguntasComplementarias: ["p2", "p3"]
        }
    });

    assert.equal(validar(examen).valido, true);
});

test("acepta modalidad combinada por estudiante sin lista complementaria fija", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 3,
            modalidad: "combinada",
            modalidadCombinada: "por-estudiante",
            preguntasObligatorias: ["p1"]
        }
    });

    assert.equal(validar(examen).valido, true);
});

test("rechaza duración ausente, no entera o no positiva", () => {
    for (const duracionMinutos of [undefined, 0, -1, 1.5, "30"]) {
        const examen = crearExamen({ duracionMinutos });
        const resultado = validar(examen);

        assert.equal(resultado.valido, false);
        assert.ok(resultado.errores.some(error => error.includes("duración")));
    }
});

test("exige guardar explícitamente ambos booleanos de aleatorización", () => {
    for (const propiedad of ["aleatorizarPreguntas", "aleatorizarRespuestas"]) {
        const configuracion = {
            ...crearExamen().configuracion
        };
        delete configuracion[propiedad];

        const resultado = validar({ configuracion });
        assert.equal(resultado.valido, false);
        assert.ok(resultado.errores.some(error => error.includes("aleatorizan")));
    }
});

test("rechaza cantidad de preguntas no positiva, no entera o superior al banco", () => {
    for (const cantidadTotal of [0, -1, 1.5, 5]) {
        const examen = crearExamen({
            seleccionPreguntas: {
                cantidadTotal,
                modalidad: "aleatoria-estudiante"
            }
        });

        assert.equal(validar(examen).valido, false);
    }
});

test("rechaza modalidad de selección no reconocida", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 2,
            modalidad: "seleccion-invalida"
        }
    });

    assert.ok(validar(examen).errores.some(error => error.includes("modalidad")));
});

test("rechaza listas fijas con preguntas repetidas, inexistentes o inactivas", () => {
    for (const preguntasSeleccionadas of [
        ["p1", "p1"],
        ["p1", "inexistente"],
        ["p1"],
        null
    ]) {
        const examen = crearExamen({
            seleccionPreguntas: {
                cantidadTotal: 2,
                modalidad: "aleatoria-fija",
                preguntasSeleccionadas
            }
        });

        assert.equal(validar(examen).valido, false);
    }
});

test("rechaza modalidad combinada sin suficientes preguntas obligatorias", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 2,
            modalidad: "combinada",
            modalidadCombinada: "por-estudiante",
            preguntasObligatorias: ["p1", "p2"]
        }
    });

    assert.equal(validar(examen).valido, false);
});

test("rechaza complementarias repetidas o coincidentes con las obligatorias", () => {
    const examen = crearExamen({
        seleccionPreguntas: {
            cantidadTotal: 3,
            modalidad: "combinada",
            modalidadCombinada: "fija",
            preguntasObligatorias: ["p1"],
            preguntasComplementarias: ["p1", "p2"]
        }
    });

    assert.ok(validar(examen).errores.some(error => error.includes("no pueden repetir")));
});

test("acepta puntuación uniforme positiva", () => {
    const examen = crearExamen({
        puntuacion: {
            puntuacionMaxima: 5,
            modalidad: "uniforme",
            valorUniforme: 0.5
        }
    });

    assert.equal(validar(examen).valido, true);
});

test("rechaza puntuación máxima o valor uniforme no positivo", () => {
    for (const puntuacion of [
        { puntuacionMaxima: 0, modalidad: "uniforme", valorUniforme: 1 },
        { puntuacionMaxima: 5, modalidad: "uniforme", valorUniforme: 0 }
    ]) {
        const examen = crearExamen({ puntuacion });
        assert.equal(validar(examen).valido, false);
    }
});

test("acepta puntuación individual positiva para todas las preguntas activas", () => {
    const examen = crearExamen({
        puntuacion: {
            puntuacionMaxima: 10,
            modalidad: "individual",
            valoresIndividuales: {
                p1: 2,
                p2: 1,
                p3: 3,
                p4: 1
            }
        }
    });

    assert.equal(validar(examen).valido, true);
});

test("rechaza puntuación individual faltante, adicional o no positiva", () => {
    for (const valoresIndividuales of [
        { p1: 1, p2: 1, p3: 1 },
        { p1: 1, p2: 1, p3: 1, p4: 1, extra: 1 },
        { p1: 1, p2: 1, p3: 1, p4: 0 }
    ]) {
        const examen = crearExamen({
            puntuacion: {
                puntuacionMaxima: 10,
                modalidad: "individual",
                valoresIndividuales
            }
        });

        assert.equal(validar(examen).valido, false);
    }
});

test("rechaza exámenes sin configuración o sin preguntas activas", () => {
    assert.equal(
        validarConfiguracionPublicacion({}, preguntasActivas).valido,
        false
    );

    assert.equal(
        validarConfiguracionPublicacion(crearExamen(), []).valido,
        false
    );
});
