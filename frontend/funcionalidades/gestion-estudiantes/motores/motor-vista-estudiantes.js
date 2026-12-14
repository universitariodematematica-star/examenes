export function crearMotorVistaEstudiantes({
    cuerpoTabla,
    grupoId
}) {
    let integrantesActuales = new Set();

    function mostrarMensaje(mensaje) {
        cuerpoTabla.replaceChildren();

        const fila = document.createElement("tr");
        const celda = document.createElement("td");

        celda.colSpan = grupoId ? 7 : 6;
        celda.className = "mensaje-tabla";
        celda.textContent = mensaje;

        fila.appendChild(celda);
        cuerpoTabla.appendChild(fila);
    }

    function actualizarSeleccion() {
        const casillasSeleccionadas = cuerpoTabla.querySelectorAll(
            ".seleccion-estudiante:checked"
        );

        const seleccionados = new Set(
            Array.from(casillasSeleccionadas).map((casilla) => casilla.dataset.uid)
        );

        const cantidad = seleccionados.size;

        const contador = document.getElementById("contador-seleccionados");
        const botonConfirmar = document.getElementById("boton-confirmar-asignacion");

        if (contador) {
            contador.textContent = `Estudiantes seleccionados: ${cantidad}`;
        }

        const hayNuevasAsignaciones = [...seleccionados].some(
            (uid) => !integrantesActuales.has(uid)
        );

        const hayDesasignaciones = [...integrantesActuales].some(
            (uid) => !seleccionados.has(uid)
        );

        if (botonConfirmar) {
            botonConfirmar.disabled = cantidad === 0;
        }
    }

    function mostrarEstudiantes(estudiantes, integrantes = new Set()) {
        integrantesActuales = integrantes;
        cuerpoTabla.replaceChildren();

        const encabezadoSeleccion = document.getElementById("encabezado-seleccion");

        if (encabezadoSeleccion) {
            encabezadoSeleccion.hidden = !grupoId;
        }

        if (estudiantes.length === 0) {
            mostrarMensaje("Todavía no hay estudiantes registrados.");
            return;
        }

        estudiantes.forEach((estudiante, indice) => {
            const fila = document.createElement("tr");

            if (grupoId) {
                const celdaSeleccion = document.createElement("td");
                const casilla = document.createElement("input");

                casilla.type = "checkbox";
                casilla.className = "seleccion-estudiante";
                casilla.dataset.uid = estudiante.uid;
                casilla.setAttribute(
                    "aria-label",
                    `Seleccionar a ${estudiante.nombre} ${estudiante.apellido}`
                );

                if (integrantesActuales.has(estudiante.uid)) {
                    casilla.checked = true;
                }

                casilla.addEventListener("change", actualizarSeleccion);
                celdaSeleccion.appendChild(casilla);
                fila.appendChild(celdaSeleccion);
            }

            const valores = [
                indice + 1,
                estudiante.nombre,
                estudiante.apellido,
                estudiante.cedula,
                estudiante.correo,
                estudiante.estado
            ];

            valores.forEach((valor) => {
                const celda = document.createElement("td");
                celda.textContent = String(valor ?? "");
                fila.appendChild(celda);
            });

            cuerpoTabla.appendChild(fila);
        });

        if (grupoId) {
            const controles = document.getElementById("controles-asignacion");
            if (controles) {
                controles.hidden = false;
            }
        }

        actualizarSeleccion();
    }

    return {
        mostrarMensaje,
        mostrarEstudiantes,
        actualizarSeleccion
    };
}