export function crearMotorBorradoCampos({
    selectCampo,
    apiFetch,
    setEstado,
    cargarCatalogos
}) {
    document.getElementById("btnBorrarCampo")?.addEventListener("click", async () => {
        const campoId = selectCampo?.value || "";
        if (!campoId) return setEstado("Selecciona un campo de estudio antes de borrar.", true);
        if (!confirm("¿Eliminar permanentemente este campo de estudio y en cascada sus exámenes, preguntas e intentos?")) return;

        try {
            setEstado("Eliminando campo de estudio en cascada...");
            const res = await apiFetch("/api/docente/borrado/campo-estudio/" + encodeURIComponent(campoId), {
                method: "DELETE"
            });
            setEstado(res.mensaje + " (" + JSON.stringify(res.detalle) + ")");
            await cargarCatalogos();
        } catch (err) {
            setEstado(err.message, true);
        }
    });
}