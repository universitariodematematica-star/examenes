export function crearMotorDestinatarios(dependencias) {
    const {
        elementos,
        apiGrupos,
        apiEstudiantes,
        realizarPeticion,
        escaparHTML,
        mostrarMensaje,
        destinatariosSeleccionados,
        actualizarSeleccion
    } = dependencias;

    let grupos = [];
    let estudiantes = [];

    async function cargarDestinatarios() {
        const [resultadoGrupos, resultadoEstudiantes] = await Promise.all([
            realizarPeticion(apiGrupos),
            realizarPeticion(apiEstudiantes)
        ]);

        grupos = (resultadoGrupos.grupos || []).filter(
            grupo => grupo.estado === "activo"
        );

        estudiantes = (resultadoEstudiantes.estudiantes || []).filter(
            estudiante => estudiante.estado === "activo"
        );

        renderizarGrupos();
        renderizarEstudiantes();
    }

    function renderizarGrupos() {
        const busqueda = elementos.buscarGrupo.value
            .trim()
            .toLocaleLowerCase("es");

        const filtrados = grupos.filter(grupo =>
            (grupo.nombre || "").toLocaleLowerCase("es").includes(busqueda)
        );

        elementos.totalGrupos.textContent =
            `${filtrados.length} de ${grupos.length} grupos activos`;

        if (!filtrados.length) {
            elementos.listaGrupos.innerHTML =
                '<p class="lista-vacia">No se encontraron grupos activos.</p>';
            return;
        }

        elementos.listaGrupos.innerHTML = filtrados.map(grupo => {
            const clave = `grupo:${grupo.id}`;
            const seleccionado = destinatariosSeleccionados.has(clave);

            return `
                <label class="elemento-seleccion">
                    <input
                        type="checkbox"
                        data-tipo="grupo"
                        data-id="${escaparHTML(grupo.id)}"
                        ${seleccionado ? "checked" : ""}
                    >
                    <span class="informacion-destinatario">
                        <strong>${escaparHTML(grupo.nombre || "Grupo sin nombre")}</strong>
                        <small>Grupo</small>
                    </span>
                </label>
            `;
        }).join("");
    }

    function renderizarEstudiantes() {
        const busqueda = elementos.buscarEstudiante.value
            .trim()
            .toLocaleLowerCase("es");

        const filtrados = estudiantes.filter(estudiante => {
            const nombre = `${estudiante.nombre} ${estudiante.apellido}`.trim();
            const texto = `${nombre} ${estudiante.correo || ""}`
                .toLocaleLowerCase("es");

            return texto.includes(busqueda);
        });

        elementos.totalEstudiantes.textContent =
            `${filtrados.length} de ${estudiantes.length} estudiantes activos`;

        if (!filtrados.length) {
            elementos.listaEstudiantes.innerHTML =
                '<p class="lista-vacia">No se encontraron estudiantes activos.</p>';
            return;
        }

        elementos.listaEstudiantes.innerHTML = filtrados.map(estudiante => {
            const clave = `estudiante:${estudiante.uid}`;
            const seleccionado = destinatariosSeleccionados.has(clave);
            const nombre = `${estudiante.nombre} ${estudiante.apellido}`.trim();

            return `
                <label class="elemento-seleccion">
                    <input
                        type="checkbox"
                        data-tipo="estudiante"
                        data-id="${escaparHTML(estudiante.uid)}"
                        ${seleccionado ? "checked" : ""}
                    >
                    <span class="informacion-destinatario">
                        <strong>${escaparHTML(nombre || "Estudiante sin nombre")}</strong>
                        <small>${escaparHTML(estudiante.correo || "Sin correo registrado")}</small>
                    </span>
                </label>
            `;
        }).join("");
    }

    function cambiarSeleccion(tipo, id, seleccionado) {
        const clave = `${tipo}:${id}`;

        if (seleccionado) {
            if (destinatariosSeleccionados.size >= 100) {
                mostrarMensaje(
                    elementos.mensajeAsignacion,
                    "Puedes seleccionar como máximo 100 destinatarios por operación.",
                    "error"
                );

                renderizarGrupos();
                renderizarEstudiantes();
                return;
            }

            const origen = tipo === "grupo" ? grupos : estudiantes;

            const destinatario = origen.find(item =>
                tipo === "grupo" ? item.id === id : item.uid === id
            );

            if (!destinatario) return;

            const nombre = tipo === "grupo"
                ? destinatario.nombre
                : `${destinatario.nombre} ${destinatario.apellido}`.trim();

            destinatariosSeleccionados.set(clave, {
                tipo,
                id,
                nombre
            });
        } else {
            destinatariosSeleccionados.delete(clave);
        }

        actualizarSeleccion();
    }

    function limpiarSeleccion() {
        destinatariosSeleccionados.clear();

        renderizarGrupos();
        renderizarEstudiantes();
        actualizarSeleccion();

        mostrarMensaje(elementos.mensajeAsignacion, "");
    }

    return {
        cargarDestinatarios,
        renderizarGrupos,
        renderizarEstudiantes,
        cambiarSeleccion,
        limpiarSeleccion,
        obtenerSeleccionados: () => destinatariosSeleccionados
    };
}