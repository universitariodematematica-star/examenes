export function actualizarVisualizacionPuntuacion() {
    const modalidad = document.querySelector(
        'input[name="modalidadPuntuacion"]:checked'
    )?.value || "uniforme";

    const valorUniforme = document.getElementById("valor-pregunta")?.value || "";

    document.querySelectorAll(".puntuacion-pregunta").forEach((bloque) => {
        const textoPuntuacion = bloque.querySelector(".puntuacion-valor-uniforme");

        if (!textoPuntuacion) return;

        if (modalidad === "uniforme") {
            textoPuntuacion.textContent = valorUniforme
                ? `${valorUniforme} puntos`
                : "Sin asignar";
        } else {
            textoPuntuacion.textContent = "Consultar valor en la sección 4";
        }
    });
}
