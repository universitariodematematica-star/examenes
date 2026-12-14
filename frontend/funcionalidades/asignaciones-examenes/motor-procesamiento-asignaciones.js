export function crearMotorProcesamientoAsignaciones(dependencias) {
    const {
        elementos,
        API_ASIGNACIONES,
        realizarPeticion,
        escaparHTML,
        mostrarMensaje,
        destinatariosSeleccionados,
        motorDestinatarios,
        motorCargaExamenes,
        actualizarSeleccion,
        cargarHistorial
    } = dependencias;

    let resolverModalIntegrantes = null;
function renderizarResultadosAsignacion(resultado) {
    const resumen = resultado.resumen || {};
    const resultados = resultado.resultados || [];

    const etiquetasEstado = {
        asignada: "Asignada correctamente",
        ya_asignada: "Ya tenía una asignación activa",
        no_valido: "Destinatario no válido",
        error: "No se pudo asignar"
    };

    const filas = resultados.map(item => `
        <li class="resultado-item">
            <span>
                <strong>${escaparHTML(item.nombreDestinatario || "Destinatario")}</strong>
                <small>${escaparHTML(etiquetasEstado[item.estado] || item.estado)}</small>
            </span>
            ${item.motivo
                ? `<small>${escaparHTML(item.motivo)}</small>`
                : ""}
        </li>
    `).join("");

    elementos.resultadoAsignacion.innerHTML = `
        <div class="resumen-resultados">
            <p><strong>${Number(resumen.asignadas || 0)}</strong> asignadas</p>
            <p><strong>${Number(resumen.yaAsignadas || 0)}</strong> ya asignadas</p>
            <p><strong>${Number(resumen.noValidas || 0)}</strong> no válidas</p>
            <p><strong>${Number(resumen.errores || 0)}</strong> errores</p>
        </div>
        <ul class="lista-resultados">${filas}</ul>
    `;

    elementos.resultadoAsignacion.hidden = false;
}

function actualizarResumenModalIntegrantes() {
    const casillas = [...elementos.listaIntegrantesAsignacion.querySelectorAll("input[type='checkbox']")];
    const seleccionados = casillas.filter(casilla => casilla.checked).length;
    const bloqueados = casillas.filter(casilla => casilla.disabled && casilla.checked).length;
    const noValidos = casillas.filter(casilla => casilla.dataset.valido === "false").length;

    elementos.resumenIntegrantesAsignacion.textContent =
        `${seleccionados} seleccionados; ${bloqueados} ya tenían el examen; ${noValidos} no válidos.`;
}

function abrirModalIntegrantes(gruposPrevisualizados) {
    const integrantesPorGrupo = gruposPrevisualizados.map(grupo => {
        const filas = (grupo.integrantes || []).map(integrante => {
            const valido = integrante.estadoUsuario === "activo";
            const yaCubierto = integrante.yaCubierto === true;
            const seleccionable = integrante.seleccionable === true;
            const marcado = valido;
            const bloqueado = !seleccionable;

            const motivo = !valido
                ? "No válido: estudiante inactivo o no habilitado"
                : yaCubierto
                    ? "Ya tiene este examen asignado"
                    : "Nueva asignación";

            return `
                <label class="integrante-asignacion ${bloqueado ? "integrante-asignacion-bloqueado" : ""}">
                    <input
                        type="checkbox"
                        data-uid="${escaparHTML(integrante.uid)}"
                        data-grupo-id="${escaparHTML(grupo.grupoId)}"
                        data-valido="${valido}"
                        data-ya-cubierto="${yaCubierto}"
                        ${marcado ? "checked" : ""}
                        ${bloqueado ? "disabled" : ""}
                    >
                    <span>
                        <strong>${escaparHTML(integrante.nombre || integrante.uid)}</strong>
                        <small>${escaparHTML(motivo)}</small>
                    </span>
                </label>
            `;
        }).join("");

        return `
            <section class="grupo-integrantes-asignacion">
                <h3>${escaparHTML(grupo.nombre || grupo.grupoId)}</h3>
                ${filas || "<p>Este grupo no tiene integrantes disponibles.</p>"}
            </section>
        `;
    }).join("");

    elementos.listaIntegrantesAsignacion.innerHTML = integrantesPorGrupo;
    actualizarResumenModalIntegrantes();
    elementos.modalIntegrantes.hidden = false;

    return new Promise(resolve => {
        resolverModalIntegrantes = resolve;
    });
}

function cerrarModalIntegrantes(resultado) {
    elementos.modalIntegrantes.hidden = true;

    if (resolverModalIntegrantes) {
        const resolver = resolverModalIntegrantes;
        resolverModalIntegrantes = null;
        resolver(resultado);
    }
}

function obtenerExclusionesModalIntegrantes() {
    const exclusiones = {};

    elementos.listaIntegrantesAsignacion
        .querySelectorAll("input[type='checkbox']")
        .forEach(casilla => {
            if (casilla.dataset.yaCubierto !== "true" && (casilla.dataset.valido !== "true" || casilla.checked)) {
                return;
            }

            const grupoId = casilla.dataset.grupoId;
            if (!exclusiones[grupoId]) {
                exclusiones[grupoId] = [];
            }

            exclusiones[grupoId].push(casilla.dataset.uid);
        });

    return exclusiones;
}

async function confirmarAsignacion() {
    const campoEstudioId = elementos.campoEstudio.value;
    const examenId = elementos.examen.value;

    if (!campoEstudioId || !examenId) {
        mostrarMensaje(
            elementos.mensajeAsignacion,
            "Selecciona el campo de estudio y el examen.",
            "error"
        );
        return;
    }

    const fechaInicio = new Date(elementos.fechaHoraInicio.value);
    const fechaFin = new Date(elementos.fechaHoraFin.value);

    if (
        !elementos.fechaHoraInicio.value ||
        !elementos.fechaHoraFin.value ||
        Number.isNaN(fechaInicio.getTime()) ||
        Number.isNaN(fechaFin.getTime()) ||
        fechaFin <= fechaInicio
    ) {
        mostrarMensaje(
            elementos.mensajeAsignacion,
            "Indica un periodo válido: el cierre debe ser posterior a la apertura.",
            "error"
        );
        return;
    }

    if (!destinatariosSeleccionados.size) {
        mostrarMensaje(
            elementos.mensajeAsignacion,
            "Selecciona al menos un destinatario.",
            "error"
        );
        return;
    }

    const campo = motorCargaExamenes.obtenerCampoEstudio(campoEstudioId);
    const examen = motorCargaExamenes.obtenerExamenDisponible(examenId);

    const cantidad = destinatariosSeleccionados.size;

    const confirmar = window.confirm(
        `Vas a asignar "${examen?.nombre || "el examen"}" del campo ` +
        `"${campo?.nombre || ""}" a ${cantidad} destinatario(s).\n\n` +
        "¿Deseas continuar?"
    );

    if (!confirmar) return;

    elementos.confirmarAsignacion.disabled = true;
    elementos.confirmarAsignacion.textContent = "Procesando...";
    mostrarMensaje(elementos.mensajeAsignacion, "Procesando las asignaciones...");

    elementos.resultadoAsignacion.hidden = true;

    try {
        const destinatarios = [...destinatariosSeleccionados.values()].map(item => ({
            tipoDestinatario: item.tipo,
            destinatarioId: item.id
        }));
        let exclusionesPorGrupo = {};

                const gruposSeleccionados = [...destinatariosSeleccionados.values()]
            .filter(item => item.tipo === "grupo");

        if (gruposSeleccionados.length > 0) {
            const previsualizacion = await realizarPeticion(
                `${API_ASIGNACIONES}/previsualizar`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        campoEstudioId: campo.id,
                        examenId: examen.id,
                        destinatarios: gruposSeleccionados.map(item => ({
                            tipoDestinatario: item.tipo,
                            destinatarioId: item.id
                        }))
                    })
                }
            );

            const gruposConCoberturaPrevia = (previsualizacion.grupos || [])
                .filter(grupo => (grupo.integrantes || []).some(integrante => integrante.yaCubierto));

            if (gruposConCoberturaPrevia.length > 0) {
                const confirmacionModal = await abrirModalIntegrantes(previsualizacion.grupos);

                if (!confirmacionModal) {
                    elementos.mensajeAsignacion.textContent = "Asignación cancelada. No se realizaron cambios.";
                    elementos.mensajeAsignacion.hidden = false;
                    return;
                }

                exclusionesPorGrupo = obtenerExclusionesModalIntegrantes();
            }
        }

        const resultado = await realizarPeticion(API_ASIGNACIONES, {
            method: "POST",
            body: JSON.stringify({
                campoEstudioId,
                examenId,
                fechaHoraInicio: fechaInicio.toISOString(),
                fechaHoraFin: fechaFin.toISOString(),
                intentosPermitidos: Number(elementos.intentosPermitidos.value),
                exclusionesPorGrupo,
                destinatarios
            })
        });

        renderizarResultadosAsignacion(resultado);

        mostrarMensaje(
            elementos.mensajeAsignacion,
            resultado.mensaje || "El proceso de asignación finalizó.",
            "exito"
        );

        motorDestinatarios.limpiarSeleccion();
        await cargarHistorial(false);
    } catch (error) {
        mostrarMensaje(
            elementos.mensajeAsignacion,
            error.message,
            "error"
        );
    } finally {
        elementos.confirmarAsignacion.textContent = "Confirmar asignación";
        actualizarSeleccion();
    }
}
    return {
        confirmarAsignacion,
        actualizarResumenModalIntegrantes,
        cerrarModalIntegrantes
    };
}