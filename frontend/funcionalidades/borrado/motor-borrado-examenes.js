export function crearMotorBorradoExamenes({
    selectCampoExamen,
    selectExamen,
    apiFetch,
    setEstado,
    cargarCatalogos
}) {
    document.getElementById("btnBorrarExamen")?.addEventListener("click", async () => {
        const campoId = selectCampoExamen?.value || "";
        const examenId = selectExamen?.value || "";
        if (!campoId) return setEstado("Selecciona un campo de estudio antes de borrar el examen.", true);
        if (!examenId) return setEstado("Selecciona un examen antes de borrar.", true);
        if (!campoId) return setEstado("No se pudo determinar el campo de estudio del examen.", true);
        if (!confirm("¿Eliminar permanentemente este examen, sus preguntas y todos los intentos asociados?")) return;

        try {
            setEstado("Eliminando examen en cascada...");
            const res = await apiFetch(
                "/api/docente/borrado/examen/" + encodeURIComponent(campoId) + "/" + encodeURIComponent(examenId),
                { method: "DELETE" }
            );
            setEstado(res.mensaje + " (" + JSON.stringify(res.detalle) + ")");
            await cargarCatalogos();
        } catch (err) {
            setEstado(err.message, true);
        }
    });
}