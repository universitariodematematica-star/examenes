const express = require("express");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { app } = require("../firebase-admin");
const verificarDocente = require("../middleware/verificar-docente");

const router = express.Router();
const auth = getAuth(app);
const db = getFirestore(app);

router.get("/", verificarDocente, async (req, res) => {
    try {
        const consulta = await db.collection("usuarios")
            .where("rol", "==", "estudiante")
            .get();

        const estudiantes = consulta.docs.map((documento) => {
            const datos = documento.data();

            return {
                uid: documento.id,
                nombre: datos.nombre || "",
                apellido: datos.apellido || "",
                correo: datos.correo || "",
                cedula: datos.cedula || "",
                estado: datos.estado || ""
            };
        });

        estudiantes.sort((a, b) => {
            const comparacionApellido = a.apellido.localeCompare(
                b.apellido,
                "es",
                { sensitivity: "base" }
            );

            if (comparacionApellido !== 0) {
                return comparacionApellido;
            }

            return a.nombre.localeCompare(
                b.nombre,
                "es",
                { sensitivity: "base" }
            );
        });

        return res.status(200).json({
            total: estudiantes.length,
            estudiantes
        });

    } catch (error) {
        console.error("Error al consultar estudiantes:", error.message);

        return res.status(500).json({
            error: "No se pudo consultar el listado de estudiantes."
        });
    }
});
router.post("/individual", verificarDocente, async (req, res) => {
    try {
        const { nombres, apellidos, cedula, correoElectronico } = req.body;

        const datos = {
            nombres: typeof nombres === "string" ? nombres.trim().replace(/\s+/g, " ") : "",
            apellidos: typeof apellidos === "string" ? apellidos.trim().replace(/\s+/g, " ") : "",
            cedula: typeof cedula === "string" ? cedula.trim() : "",
            correoElectronico: typeof correoElectronico === "string"
                ? correoElectronico.trim().toLowerCase()
                : ""
        };

        if (!datos.nombres || !datos.apellidos || !datos.cedula || !datos.correoElectronico) {
            return res.status(400).json({
                error: "Todos los campos son obligatorios."
            });
        }

        if (datos.nombres.length > 80 || datos.apellidos.length > 80) {
            return res.status(400).json({
                error: "Los nombres o apellidos superan el límite permitido."
            });
        }

        if (datos.cedula.length > 30) {
            return res.status(400).json({
                error: "La cédula supera el límite permitido."
            });
        }

        if (datos.cedula.length < 6) {
            return res.status(400).json({
                error: "La cédula debe tener al menos 6 caracteres para utilizarse como contraseña inicial."
            });
        }

        if (datos.correoElectronico.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correoElectronico)) {
            return res.status(400).json({
                error: "El correo electrónico no es válido."
            });
        }

        const coincidenciaCedula = await db.collection("usuarios")
            .where("cedula", "==", datos.cedula)
            .limit(1)
            .get();

        if (!coincidenciaCedula.empty) {
            return res.status(409).json({
                error: "Ya existe un estudiante registrado con esa cédula."
            });
        }

        try {
            await auth.getUserByEmail(datos.correoElectronico);

            return res.status(409).json({
                error: "El correo electrónico ya está registrado en Firebase Authentication."
            });
        } catch (error) {
            if (error.code !== "auth/user-not-found") {
                throw error;
            }
        }

        let usuario;

        try {
            usuario = await auth.createUser({
                email: datos.correoElectronico,
                displayName: `${datos.nombres} ${datos.apellidos}`,
                password: datos.cedula,
                emailVerified: false,
                disabled: false
            });

            await db.collection("usuarios").doc(usuario.uid).create({
                nombre: datos.nombres,
                apellido: datos.apellidos,
                correo: datos.correoElectronico,
                cedula: datos.cedula,
                rol: "estudiante",
                estado: "activo",
                debeCambiarContrasena: true,
                fechaCreacion: FieldValue.serverTimestamp()
            });

        } catch (error) {
            if (usuario) {
                try {
                    await db.collection("usuarios").doc(usuario.uid).delete();
                } catch (errorReversion) {
                    console.error("Error al revertir el perfil:", errorReversion.message);
                }

                try {
                    await auth.deleteUser(usuario.uid);
                } catch (errorReversion) {
                    console.error("Error al revertir la cuenta:", errorReversion.message);
                }
            }

            throw error;
        }

        return res.status(201).json({
            estado: "creado",
            mensaje: "Estudiante registrado correctamente.",
            estudiante: {
                uid: usuario.uid,
                nombres: datos.nombres,
                apellidos: datos.apellidos,
                correoElectronico: datos.correoElectronico
            }
        });

    } catch (error) {
        console.error("Error al registrar estudiante individual:", error.message);

        if (error.code === "auth/email-already-exists") {
            return res.status(409).json({
                error: "El correo electrónico ya pertenece a una cuenta existente."
            });
        }

        if (error.code === "auth/invalid-password") {
            return res.status(400).json({
                error: "La cédula no cumple los requisitos de contraseña de Firebase."
            });
        }

        return res.status(500).json({
            error: "No se pudo registrar al estudiante."
        });
    }
});

module.exports = router;
