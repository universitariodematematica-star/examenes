export function crearMotorHistorialAsignaciones(dependencias) {
    const {
        elementos,
        API_ASIGNACIONES,
        realizarPeticion,
        mostrarMensaje,
        escaparHTML,
        motorCargaExamenes
    } = dependencias;

    let cursorHistorial = null;
    let totalHistorial = 0;
    let cantidadHistorial = 0;
    let cargandoHistorial = false;

    function formatearFecha(fecha) {
        if (!fecha) return "—";

        const valor = new Date(fecha);

        if (Number.isNaN(valor.getTime())) return "—";

        return valor.toLocaleString("es-EC", {
            dateStyle: "short",
            timeStyle: "short"
        });
    }

    function etiquetaEstado(estado) {
        if (estado === "activa") {
            return '<span class="estado-asignacion activa">Activa</span>';
        }

        if (estado === "revocada") {
            return '<span class="estado-asignacion revocada">Revocada</span>';
        }

        return `<span>${escaparHTML(estado || "Desconocido")}</span>`;
    }

    function construirParametrosHistorial() {
        const parametros = new URLSearchParams();

        const campoEstudioId = elementos.filtroCampo.value;
        const examenId = elementos.filtroExamen.value;

        if (campoEstudioId) parametros.set("campoEstudioId", campoEstudioId);
        if (examenId) parametros.set("examenId", examenId);

        parametros.set("limite", "20");

        return parametros;
    }

    function renderizarHistorial(asignaciones, anexar = false) {
        if (!anexar) {
            elementos.tablaHistorial.innerHTML = "";
        }

        if (!asignaciones.length && !anexar) {
            elementos.tablaHistorial.innerHTML = `
                <tr>
                    <td colspan="8" class="tabla-vacia">
                        No se encontraron asignaciones con los filtros seleccionados.
                    </td>
                </tr>
            `;
            return;
        }

        const filas = asignaciones.map(asignacion => {
            const destinatario = asignacion.tipoDestinatario === "grupo"
                ? "Grupo"
                : "Estudiante";

            const accion = asignacion.estado === "activa"
                ? `<button
                        type="button"
                        class="boton-revocar"
                        data-revocar="${escaparHTML(asignacion.id)}"
                    >Revocar</button>`
                : "—";

            return `
                <tr>
                    <td>${escaparHTML(asignacion.nombreCampoEstudio)}</td>
                    <td>${escaparHTML(asignacion.nombreExamen)}</td>
                    <td>${escaparHTML(asignacion.nombreDestinatario)}</td>
                    <td>${destinatario}</td>
                    <td>${formatearFecha(asignacion.fechaAsignacion)}</td>
                    <td>${etiquetaEstado(asignacion.estado)}</td>
                    <td>${formatearFecha(asignacion.fechaRevocacion)}</td>
                    <td>${accion}</td>
                </tr>
            `;
        }).join("");

        elementos.tablaHistorial.insertAdjacentHTML("beforeend", filas);
    }

    async function cargarHistorial(anexar = false) {
        if (cargandoHistorial) return;

        let parametros;

        try {
            parametros = construirParametrosHistorial();
        } catch (error) {
            mostrarMensaje(elementos.mensajeHistorial, error.message, "error");
            return;
        }

        if (anexar && !cursorHistorial) return;

        if (anexar) {
            parametros.set("cursor", cursorHistorial);
        } else {
            cursorHistorial = null;
            totalHistorial = 0;
            cantidadHistorial = 0;
        }

        cargandoHistorial = true;
        elementos.botonMasHistorial.disabled = true;

        mostrarMensaje(
            elementos.mensajeHistorial,
            anexar ? "Cargando más registros..." : "Consultando historial..."
        );

        try {
            const resultado = await realizarPeticion(
                `${API_ASIGNACIONES}?${parametros.toString()}`
            );

            const asignaciones = resultado.asignaciones || [];

            renderizarHistorial(asignaciones, anexar);

            totalHistorial = Number(resultado.total || 0);
            cantidadHistorial += asignaciones.length;
            cursorHistorial = resultado.hayMas
                ? resultado.siguienteCursor
                : null;

            elementos.informacionPaginacion.textContent =
                `Mostrando ${cantidadHistorial} de ${totalHistorial} asignaciones`;

            elementos.botonMasHistorial.hidden = !resultado.hayMas;

            mostrarMensaje(
                elementos.mensajeHistorial,
                totalHistorial
                    ? ""
                    : "No existen asignaciones que coincidan con los filtros."
            );
        } catch (error) {
            mostrarMensaje(
                elementos.mensajeHistorial,
                error.message,
                "error"
            );
        } finally {
            cargandoHistorial = false;
            elementos.botonMasHistorial.disabled = false;
        }
    }

    function registrarEventos() {
        elementos.toggleHistorial.addEventListener("click", () => {
            const oculto = elementos.contenidoHistorial.hidden;
            elementos.contenidoHistorial.hidden = !oculto;
            elementos.toggleHistorial.textContent = oculto
                ? "Ocultar historial"
                : "Mostrar historial";
            elementos.toggleHistorial.setAttribute("aria-expanded", String(oculto));
        });

        elementos.filtroCampo.addEventListener("change", async () => {
            await motorCargaExamenes.cargarExamenesFiltro();
            await cargarHistorial(false);
        });

elementos.limpiarFiltros.addEventListener("click", async () => {
            elementos.filtroCampo.value = "";
            elementos.filtroExamen.value = "";

            await motorCargaExamenes.cargarExamenesFiltro();
            await cargarHistorial(false);
        });

        elementos.botonMasHistorial.addEventListener(
            "click",
            () => cargarHistorial(true)
        );
    }

    return {
        cargarHistorial,
        registrarEventos
    };
}