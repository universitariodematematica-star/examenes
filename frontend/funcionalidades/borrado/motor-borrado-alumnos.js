export function crearMotorBorradoAlumnos({
    selectAlumno,
    apiFetch,
    setEstado,
    cargarCatalogos
}) {
    document.getElementById("btnBorrarAlumno")?.addEventListener("click", async () => {
        const uid = selectAlumno?.value || "";
        if (!uid) return setEstado("Selecciona un alumno antes de borrar.", true);
        if (!confirm("¿Eliminar permanentemente este alumno, su cuenta de acceso y en cascada sus ciclos/intentos?")) return;

        try {
            setEstado("Eliminando alumno en cascada...");
            const res = await apiFetch("/api/docente/borrado/alumno/" + encodeURIComponent(uid), {
                method: "DELETE"
            });
            setEstado(res.mensaje + " (" + JSON.stringify(res.detalle) + ")");
            await cargarCatalogos();
        } catch (err) {
            setEstado(err.message, true);
        }
    });
}
