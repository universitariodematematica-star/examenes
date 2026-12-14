import { API_BASE } from "../../../configuracion/api.js";

const API_CANDIDATOS =
    API_BASE + "/api/docente/candidatos/pendientes";

export function crearMotorDescargaCandidatos({
    botonDescarga,
    estadoDescarga,
    esperarSesion
}) {
    async function descargarCandidatos() {
        botonDescarga.disabled = true;
        estadoDescarga.textContent = "Consultando candidatos pendientes...";

        try {
            const usuario = await esperarSesion();

            if (!usuario) {
                throw new Error("No hay una sesión docente activa.");
            }

            const token = await usuario.getIdToken();

            const respuesta = await fetch(API_CANDIDATOS, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (!respuesta.ok) {
                if (respuesta.status === 401 || respuesta.status === 403) {
                    throw new Error("La sesión no tiene autorización docente para consultar los candidatos.");
                }

                throw new Error(`No se pudieron consultar los candidatos. HTTP ${respuesta.status}.`);
            }

            const resultado = await respuesta.json();
            const candidatos = resultado.candidatos;

            if (!Array.isArray(candidatos)) {
                throw new Error("La respuesta del servidor no contiene una lista válida de candidatos.");
            }

            if (candidatos.length === 0) {
                estadoDescarga.textContent = "No hay candidatos pendientes para descargar.";
                return;
            }

            const XLSX = await import(
                "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs"
            );

            const filas = [
                [
                    "Nombres",
                    "Apellidos",
                    "Cédula de identidad",
                    "Correo electrónico",
                    "ID de candidato"
                ],
                ...candidatos.map((candidato) => [
                    candidato.nombres || "",
                    candidato.apellidos || "",
                    String(candidato.cedula || ""),
                    candidato.correoElectronico || "",
                    candidato.id || ""
                ])
            ];

            const hoja = XLSX.utils.aoa_to_sheet(filas);

            hoja["!cols"] = [
                { wch: 28 },
                { wch: 28 },
                { wch: 22 },
                { wch: 38 },
                { wch: 20, hidden: true }
            ];

            for (let fila = 2; fila <= filas.length; fila++) {
                const celda = hoja[`C${fila}`];

                if (celda) {
                    celda.t = "s";
                    celda.v = String(celda.v);
                }
            }

            const libro = XLSX.utils.book_new();

            XLSX.utils.book_append_sheet(
                libro,
                hoja,
                "Candidatos pendientes"
            );

            const fecha = new Date().toISOString().slice(0, 10);
            const nombreArchivo = `candidatos_pendientes_${fecha}.xlsx`;

            XLSX.writeFileXLSX(libro, nombreArchivo);

            estadoDescarga.textContent =
                `Descarga generada correctamente: ${candidatos.length} candidatos.`;

        } catch (error) {
            console.error("Error al descargar candidatos:", error);
            estadoDescarga.textContent = error.message;

        } finally {
            botonDescarga.disabled = false;
        }
    }

    botonDescarga.addEventListener("click", descargarCandidatos);
}