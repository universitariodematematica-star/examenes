const express = require("express");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");

const router = express.Router();
const auth = getAuth(app);
const db = getFirestore(app);

const TAMANO_LOTE = 50;
const CONCURRENCIA_MAXIMA = 5;

function normalizarEstudiante(estudiante) {
    return {
        nombres: typeof estudiante?.nombres === "string"
            ? estudiante.nombres.trim().replace(/\s+/g, " ")
            : "",
        apellidos: typeof estudiante?.apellidos === "string"
            ? estudiante.apellidos.trim().replace(/\s+/g, " ")
            : "",
        cedula: typeof estudiante?.cedula === "string"
            ? estudiante.cedula.trim()
            : "",
        correoElectronico: typeof estudiante?.correoElectronico === "string"
            ? estudiante.correoElectronico.trim().toLowerCase()
            : "",
        candidatoId: estudiante?.candidatoId == null
            ? null
            : typeof estudiante.candidatoId === "string"
                ? estudiante.candidatoId.trim()
                : "",
        filaExcel: Number.isSafeInteger(estudiante?.filaExcel) &&
            estudiante.filaExcel >= 2
                ? estudiante.filaExcel
                : null
    };
}

function validarEstudiante(datos, fila) {
    const errores = [];

    if (!datos.nombres || !datos.apellidos || !datos.cedula || !datos.correoElectronico) {
        errores.push("Todos los campos son obligatorios.");
    }

    if (datos.nombres.length > 80 || datos.apellidos.length > 80) {
        errores.push("Los nombres o apellidos superan los 80 caracteres.");
    }

    if (datos.cedula.length < 6 || datos.cedula.length > 30) {
        errores.push("La cédula debe tener entre 6 y 30 caracteres.");
    }

    if (
        datos.correoElectronico.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correoElectronico)
    ) {
        errores.push("El correo electrónico no es válido.");
    }

    if (
        datos.candidatoId !== null &&
        (
            !datos.candidatoId ||
            datos.candidatoId.length > 150
        )
    ) {
        errores.push("El ID de candidato está vacío o no es válido.");
    }

    return errores.map(mensaje => ({ fila, mensaje }));
}

function normalizarNombreCandidato(valor) {
    return typeof valor === "string"
        ? valor.trim().replace(/\s+/g, " ")
        : "";
}

function candidatoCoincide(datosCandidato, datos) {
    return (
        normalizarNombreCandidato(datosCandidato.nombres) === datos.nombres &&
        normalizarNombreCandidato(datosCandidato.apellidos) === datos.apellidos &&
        typeof datosCandidato.cedula === "string" &&
        datosCandidato.cedula.trim() === datos.cedula &&
        typeof datosCandidato.correoElectronico === "string" &&
        datosCandidato.correoElectronico.trim().toLowerCase() === datos.correoElectronico
    );
}

async function registrarEstudiante(datos, fila) {
    let usuario = null;
    let referenciaCandidato = null;

    try {
        if (datos.candidatoId !== null) {
            referenciaCandidato = db.collection("candidatos")
                .doc(datos.candidatoId);

            const candidatoSnapshot = await referenciaCandidato.get();

            if (
                !candidatoSnapshot.exists ||
                candidatoSnapshot.data().estado !== "pendiente" ||
                !candidatoCoincide(candidatoSnapshot.data(), datos)
            ) {
                return {
                    fila,
                    estado: "no_creado",
                    correoElectronico: datos.correoElectronico,
                    mensaje: "El candidato ya no existe, no está pendiente o sus datos no coinciden. No se creó la cuenta."
                };
            }
        }

        const coincidenciaCedula = await db.collection("usuarios")
            .where("cedula", "==", datos.cedula)
            .limit(1)
            .get();

        if (!coincidenciaCedula.empty) {
            return {
                fila,
                estado: "no_creado",
                correoElectronico: datos.correoElectronico,
                mensaje: "La cédula ya está registrada."
            };
        }

        try {
            await auth.getUserByEmail(datos.correoElectronico);

            return {
                fila,
                estado: "no_creado",
                correoElectronico: datos.correoElectronico,
                mensaje: "El correo electrónico ya está registrado."
            };
        } catch (error) {
            if (error.code !== "auth/user-not-found") {
                throw error;
            }
        }

        usuario = await auth.createUser({
            email: datos.correoElectronico,
            displayName: `${datos.nombres} ${datos.apellidos}`,
            password: datos.cedula,
            emailVerified: false,
            disabled: false
        });

        const referenciaUsuario = db.collection("usuarios").doc(usuario.uid);

        const perfilEstudiante = {
            nombre: datos.nombres,
            apellido: datos.apellidos,
            correo: datos.correoElectronico,
            cedula: datos.cedula,
            rol: "estudiante",
            estado: "activo",
            debeCambiarContrasena: true,
            fechaCreacion: FieldValue.serverTimestamp()
        };

        if (referenciaCandidato) {
            await db.runTransaction(async (transaccion) => {
                const candidatoSnapshot = await transaccion.get(
                    referenciaCandidato
                );

                if (
                    !candidatoSnapshot.exists ||
                    candidatoSnapshot.data().estado !== "pendiente" ||
                    !candidatoCoincide(candidatoSnapshot.data(), datos)
                ) {
                    const error = new Error(
                        "El candidato cambió, dejó de estar pendiente o sus datos ya no coinciden."
                    );
                    error.code = "candidato/no-valido";
                    throw error;
                }

                transaccion.create(referenciaUsuario, perfilEstudiante);
                transaccion.update(referenciaCandidato, {
                    estado: "registrado",
                    usuarioUid: usuario.uid,
                    fechaConversion: FieldValue.serverTimestamp()
                });
            });
        } else {
            await referenciaUsuario.create(perfilEstudiante);
        }

        return {
            fila,
            estado: "creado",
            correoElectronico: datos.correoElectronico,
            mensaje: "Estudiante registrado correctamente."
        };

    } catch (error) {
        if (usuario) {
            try {
                await db.collection("usuarios").doc(usuario.uid).delete();
            } catch (errorReversion) {
                console.error(
                    "Error al revertir el perfil:",
                    errorReversion.message
                );
            }

            try {
                await auth.deleteUser(usuario.uid);
            } catch (errorReversion) {
                console.error(
                    "Error al revertir la cuenta:",
                    errorReversion.message
                );
            }
        }

        let mensaje = "No se pudo registrar al estudiante.";

        if (error.code === "candidato/no-valido") {
            mensaje = "El candidato cambió o ya fue procesado. No se eliminó ningún otro candidato.";
        } else if (error.code === "auth/email-already-exists") {
            mensaje = "El correo electrónico ya pertenece a una cuenta existente.";
        } else if (error.code === "auth/invalid-password") {
            mensaje = "La cédula no cumple los requisitos de contraseña de Firebase.";
        }

        console.error(`Error en la fila ${fila}:`, error.message);

        return {
            fila,
            estado: "no_creado",
            correoElectronico: datos.correoElectronico,
            mensaje
        };
    }
}

async function procesarLote(lote) {
    const resultados = new Array(lote.length);
    let siguiente = 0;

    async function trabajador() {
        while (true) {
            const posicion = siguiente++;

            if (posicion >= lote.length) {
                return;
            }

            const estudiante = lote[posicion];

            resultados[posicion] = await registrarEstudiante(
                estudiante.datos,
                estudiante.fila
            );
        }
    }

    const cantidadTrabajadores = Math.min(
        CONCURRENCIA_MAXIMA,
        lote.length
    );

    await Promise.all(
        Array.from({ length: cantidadTrabajadores }, () => trabajador())
    );

    return resultados;
}

router.post("/masivo", verificarDocente, async (req, res) => {
    try {
        const estudiantesRecibidos = req.body?.estudiantes;

        if (
            !Array.isArray(estudiantesRecibidos) ||
            estudiantesRecibidos.length === 0
        ) {
            return res.status(400).json({
                error: "Debes enviar una lista de estudiantes."
            });
        }

        const estudiantes = [];
        const errores = [];
        const cedulasVistas = new Set();
        const correosVistos = new Set();
        const idsCandidatosVistos = new Set();

        for (let i = 0; i < estudiantesRecibidos.length; i++) {
            const datos = normalizarEstudiante(estudiantesRecibidos[i]);
            const fila = datos.filaExcel;

            if (fila === null) {
                errores.push({
                    fila: i + 2,
                    mensaje: "No se recibió un número de fila Excel válido."
                });
            } else {
                errores.push(...validarEstudiante(datos, fila));
            }

            if (datos.cedula) {
                if (cedulasVistas.has(datos.cedula)) {
                    errores.push({
                        fila,
                        mensaje: "La cédula está repetida dentro del archivo."
                    });
                } else {
                    cedulasVistas.add(datos.cedula);
                }
            }

            if (datos.correoElectronico) {
                if (correosVistos.has(datos.correoElectronico)) {
                    errores.push({
                        fila,
                        mensaje: "El correo electrónico está repetido dentro del archivo."
                    });
                } else {
                    correosVistos.add(datos.correoElectronico);
                }
            }

            if (datos.candidatoId) {
                if (idsCandidatosVistos.has(datos.candidatoId)) {
                    errores.push({
                        fila,
                        mensaje: "El ID de candidato está repetido dentro del archivo."
                    });
                } else {
                    idsCandidatosVistos.add(datos.candidatoId);
                }
            }

            estudiantes.push({ datos, fila });
        }

        if (errores.length > 0) {
            return res.status(400).json({
                estado: "validacion_fallida",
                mensaje: "No se creó ninguna cuenta porque la nómina contiene errores.",
                totalEstudiantes: estudiantes.length,
                totalErrores: errores.length,
                errores
            });
        }

        const resultados = [];

        for (
            let inicio = 0;
            inicio < estudiantes.length;
            inicio += TAMANO_LOTE
        ) {
            const lote = estudiantes.slice(
                inicio,
                inicio + TAMANO_LOTE
            );

            const resultadosLote = await procesarLote(lote);

            resultados.push(...resultadosLote);
        }

        const creados = resultados.filter(
            resultado => resultado.estado === "creado"
        ).length;

        const noCreados = resultados.length - creados;

        return res.status(200).json({
            estado: "procesado",
            mensaje: "La nómina terminó de procesarse.",
            totalEstudiantes: estudiantes.length,
            creados,
            noCreados,
            resultados
        });

    } catch (error) {
        console.error("Error en el registro masivo:", error.message);

        return res.status(500).json({
            error: "Ocurrió un error al procesar la nómina."
        });
    }
});

module.exports = router;

