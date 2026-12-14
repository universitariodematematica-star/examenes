import { API_BASE } from "../../../configuracion/api.js";

export function crearMotorRegistroIndividual({
    formularioIndividual,
    campoNombres,
    campoApellidos,
    campoCedula,
    campoCorreo,
    botonRegistrar,
    estadoRegistro,
    esperarSesion
}) {
    const API_REGISTRO_INDIVIDUAL =
        API_BASE + "/api/docente/estudiantes/individual";

    async function registrarEstudiante(evento) {
        evento.preventDefault();

        botonRegistrar.disabled = true;
        estadoRegistro.textContent = "Registrando estudiante...";

        try {
            const usuario = await esperarSesion();

            if (!usuario) {
                throw new Error("No hay una sesión docente activa.");
            }

            const token = await usuario.getIdToken();

            const datos = {
                nombres: campoNombres.value.trim(),
                apellidos: campoApellidos.value.trim(),
                cedula: campoCedula.value.trim(),
                correoElectronico: campoCorreo.value.trim()
            };

            const respuesta = await fetch(API_REGISTRO_INDIVIDUAL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(datos)
            });

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(
                    resultado.error || `No se pudo registrar el estudiante. HTTP ${respuesta.status}.`
                );
            }

            estadoRegistro.textContent =
                resultado.mensaje || "Estudiante registrado correctamente.";

            formularioIndividual.reset();

        } catch (error) {
            console.error("Error al registrar estudiante:", error);

            estadoRegistro.textContent =
                error.message || "Ocurrió un error al registrar el estudiante.";

        } finally {
            botonRegistrar.disabled = false;
        }
    }

    formularioIndividual.addEventListener("submit", registrarEstudiante);

    return {
        registrarEstudiante
    };
}