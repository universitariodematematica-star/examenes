export function crearMotorVistaGrupos({
    selectorGrupos,
    cuerpoTabla,
    encabezadoSeleccion,
    contadorSeleccionados,
    botonConfirmar,
    obtenerModoAsignacion,
    obtenerIntegrantesActuales
}) {
    function mostrarMensajeTabla(mensaje) {
        cuerpoTabla.replaceChildren();

        const fila = document.createElement("tr");
        const celda = document.createElement("td");

        celda.colSpan = encabezadoSeleccion.hidden ? 6 : 7;
        celda.className = "mensaje-tabla";
        celda.textContent = mensaje;

        fila.appendChild(celda);
        cuerpoTabla.appendChild(fila);
    }

    function cargarSelector(grupos, grupoSeleccionado = "") {
        selectorGrupos.replaceChildren();

        const opcionInicial = document.createElement("option");
        opcionInicial.value = "";
        opcionInicial.textContent = "Selecciona un grupo";

        selectorGrupos.appendChild(opcionInicial);

        grupos.forEach((grupo) => {
            const opcion = document.createElement("option");

            opcion.value = grupo.id;
            opcion.textContent = grupo.nombre;

            selectorGrupos.appendChild(opcion);
        });

        selectorGrupos.value = grupoSeleccionado;
    }

    function obtenerSeleccionados() {
        if (!obtenerModoAsignacion()) {
            return new Set();
        }

        return new Set(
            Array.from(
                cuerpoTabla.querySelectorAll(".seleccion-estudiante:checked")
            ).map((casilla) => casilla.dataset.uid)
        );
    }

    function actualizarSeleccion() {
        if (!obtenerModoAsignacion()) {
            return;
        }

        const integrantesActuales = obtenerIntegrantesActuales();
        const seleccionados = obtenerSeleccionados();

        contadorSeleccionados.textContent =
            `Estudiantes seleccionados: ${seleccionados.size}`;

        const hayNuevasAsignaciones = [...seleccionados].some(
            (uid) => !integrantesActuales.has(uid)
        );

        const hayDesasignaciones = [...integrantesActuales].some(
            (uid) => !seleccionados.has(uid)
        );

        botonConfirmar.disabled =
            !hayNuevasAsignaciones && !hayDesasignaciones;
    }

    function mostrarIntegrantes(estudiantes) {
        cuerpoTabla.replaceChildren();

        if (estudiantes.length === 0) {
            mostrarMensajeTabla(
                "Este grupo todavía no tiene estudiantes asignados."
            );
            return;
        }

        estudiantes.forEach((estudiante, indice) => {
            const fila = document.createElement("tr");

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
    }

    function mostrarEstudiantes(estudiantes) {
        cuerpoTabla.replaceChildren();

        if (estudiantes.length === 0) {
            mostrarMensajeTabla("Todavía no hay estudiantes registrados.");
            actualizarSeleccion();
            return;
        }

        const integrantesActuales = obtenerIntegrantesActuales();

        estudiantes.forEach((estudiante, indice) => {
            const fila = document.createElement("tr");

            const celdaSeleccion = document.createElement("td");
            const casilla = document.createElement("input");

            casilla.type = "checkbox";
            casilla.className = "seleccion-estudiante";
            casilla.dataset.uid = estudiante.uid;

            casilla.setAttribute(
                "aria-label",
                `Seleccionar a ${estudiante.nombre} ${estudiante.apellido}`
            );

            casilla.checked = integrantesActuales.has(estudiante.uid);
            casilla.addEventListener("change", actualizarSeleccion);

            celdaSeleccion.appendChild(casilla);
            fila.appendChild(celdaSeleccion);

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

        actualizarSeleccion();
    }

    return {
        mostrarMensajeTabla,
        cargarSelector,
        obtenerSeleccionados,
        actualizarSeleccion,
        mostrarIntegrantes,
        mostrarEstudiantes
    };
}