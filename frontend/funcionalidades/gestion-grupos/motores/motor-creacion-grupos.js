export function crearMotorCreacionGrupos({
    formulario,
    campoNombre,
    API_GRUPOS,
    realizarPeticion,
    cargarGrupos,
    mostrarMensaje
}) {
    async function crearGrupo(evento) {
        evento.preventDefault();

        const nombre = campoNombre.value.trim();

        if (nombre.length < 2 || nombre.length > 80) {
            mostrarMensaje(
                "El nombre debe tener entre 2 y 80 caracteres.",
                "error"
            );
            return;
        }

        const botonCrear = formulario.querySelector('button[type="submit"]');

        botonCrear.disabled = true;

        try {
            const resultado = await realizarPeticion(API_GRUPOS, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ nombre })
            });

            const grupoCreado = resultado.grupo;

            formulario.reset();

            await cargarGrupos(grupoCreado.id);

            mostrarMensaje(
                resultado.mensaje || "Grupo creado correctamente.",
                "exito"
            );

        } catch (error) {
            mostrarMensaje(error.message, "error");

        } finally {
            botonCrear.disabled = false;
        }
    }

    return { crearGrupo };
}