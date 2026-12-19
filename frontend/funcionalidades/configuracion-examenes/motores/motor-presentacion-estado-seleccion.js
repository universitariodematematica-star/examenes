export function crearPresentacionEstadoSeleccion({
    contenedorSeleccionManual,
    contenedorSeleccionCombinada,
    estadoSeleccionPreguntas
}) {
    function actualizarModalidadSeleccion() {
        const modalidad = document.querySelector(
            'input[name="modalidadSeleccion"]:checked'
        )?.value;

        contenedorSeleccionManual.hidden = modalidad !== "manual";
        contenedorSeleccionCombinada.hidden = modalidad !== "combinada";
    }

    function mostrarEstado(mensaje, guardado = false) {
        estadoSeleccionPreguntas.textContent = mensaje;
        estadoSeleccionPreguntas.classList.toggle("estado-guardado", guardado);
        estadoSeleccionPreguntas.classList.toggle(
            "estado-pendiente",
            mensaje !== "" && !guardado
        );
    }

    return {
        actualizarModalidadSeleccion,
        mostrarEstado
    };
}
