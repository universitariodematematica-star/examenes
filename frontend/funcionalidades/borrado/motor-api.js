export function crearMotorApi({ auth, estadoBorrado, apiBase }) {

    function setEstado(texto, esError = false) {
        if (!estadoBorrado) return;
        estadoBorrado.textContent = texto;
        estadoBorrado.style.color = esError ? "#b91c1c" : "#0f766e";
    }

    async function obtenerToken() {
        const user = auth.currentUser;

        if (!user) {
            throw new Error("Debes iniciar sesión como docente para ejecutar borrados.");
        }

        return user.getIdToken();
    }

    async function apiFetch(ruta, opciones = {}) {
        const token = await obtenerToken();

        const resp = await fetch(apiBase + ruta, {
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + token,
                ...(opciones.headers || {})
            }
        });

        const data = await resp.json().catch(() => ({}));

        if (!resp.ok) {
            throw new Error(data.error || ("Error HTTP " + resp.status));
        }

        return data;
    }

    return {
        setEstado,
        obtenerToken,
        apiFetch
    };
}