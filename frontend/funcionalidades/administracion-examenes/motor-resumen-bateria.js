export function crearMotorResumenBateria({ consultarAPI, establecerTexto }) {
    const tiposBateria = [
        { tipo: "seleccion-unica", id: "bateria-seleccion-unica" },
        { tipo: "seleccion-simple-inversa", id: "bateria-seleccion-simple-inversa" },
        { tipo: "seleccion-multiple", id: "bateria-seleccion-multiple" },
        { tipo: "verdadero-falso", id: "bateria-verdadero-falso" },
        { tipo: "respuesta-corta", id: "bateria-respuesta-corta" },
        { tipo: "desarrollo", id: "bateria-desarrollo" },
        { tipo: "completacion-opciones", id: "bateria-completacion-opciones" },
        { tipo: "completacion-escritura", id: "bateria-completacion-escritura" }
    ];

    function limpiarBateria() {
        establecerTexto("total-bateria-preguntas", "—");
        tiposBateria.forEach(({ id }) => establecerTexto(id, "—"));
        establecerTexto("estado-bateria", "");
    }

    function mostrarResumenBateria(datos) {
        establecerTexto("total-bateria-preguntas", datos.totalPreguntas ?? 0);

        tiposBateria.forEach(({ tipo, id }) => {
            establecerTexto(id, datos.distribucionPorTipo?.[tipo] ?? 0);
        });

        const tiposNoReconocidos = Number(datos.tiposNoReconocidos) || 0;
        establecerTexto(
            "estado-bateria",
            tiposNoReconocidos > 0
                ? `Hay ${tiposNoReconocidos} pregunta(s) activa(s) con tipos no reconocidos.`
                : ""
        );
    }

    async function cargarResumenBateria(campoId, examenId) {
        const estadoBateria = document.getElementById("estado-bateria");
        estadoBateria.textContent = "Consultando el banco de preguntas...";

        try {
            const datos = await consultarAPI(
                `/campos-estudio/${encodeURIComponent(campoId)}/examenes/${encodeURIComponent(examenId)}/bateria-preguntas/resumen`
            );
            mostrarResumenBateria(datos);
        } catch (error) {
            console.error("Error al consultar la batería de preguntas:", error);
            estadoBateria.textContent = "No se pudo consultar la batería de preguntas.";
        }
    }

    return {
        limpiarBateria,
        cargarResumenBateria
    };
}