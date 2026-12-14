export function consolidarFilasPorEstudiante(listaCiclos) {
    const mapaEstudiantes = new Map();

    listaCiclos.forEach((ciclo, idx) => {
        const claveEstudiante = ciclo.estudianteUid || ciclo.cicloId || ("sin-uid-" + idx);
        let grupoEstudiante = mapaEstudiantes.get(claveEstudiante);

        if (!grupoEstudiante) {
            grupoEstudiante = {
                estudianteUid: ciclo.estudianteUid || "",
                nombreEstudiante: ciclo.nombreEstudiante || "",
                apellidoEstudiante: ciclo.apellidoEstudiante || "",
                nombreCompleto: ciclo.nombreCompleto || "",
                nombreGrupo: ciclo.nombreGrupo || "",
                intentos: []
            };
            mapaEstudiantes.set(claveEstudiante, grupoEstudiante);
        } else {
            if (!grupoEstudiante.nombreEstudiante && ciclo.nombreEstudiante) grupoEstudiante.nombreEstudiante = ciclo.nombreEstudiante;
            if (!grupoEstudiante.apellidoEstudiante && ciclo.apellidoEstudiante) grupoEstudiante.apellidoEstudiante = ciclo.apellidoEstudiante;
            if (!grupoEstudiante.nombreCompleto && ciclo.nombreCompleto) grupoEstudiante.nombreCompleto = ciclo.nombreCompleto;
            if (!grupoEstudiante.nombreGrupo && ciclo.nombreGrupo) grupoEstudiante.nombreGrupo = ciclo.nombreGrupo;
        }

        const intentosCiclo = Array.isArray(ciclo.intentos) ? ciclo.intentos : [];
        intentosCiclo.forEach((intento, ordenIntento) => {
            grupoEstudiante.intentos.push({
                ...intento,
                cicloId: ciclo.cicloId,
                numeroCiclo: typeof ciclo.numeroCiclo === "number" ? ciclo.numeroCiclo : 0,
                _ordenOriginal: (typeof ciclo.numeroCiclo === "number" ? ciclo.numeroCiclo : 0) * 100000 +
                    (typeof intento.numeroIntento === "number" ? intento.numeroIntento : ordenIntento + 1)
            });
        });
    });

    return Array.from(mapaEstudiantes.values()).map(est => {
        const intentosOrdenados = [...est.intentos].sort((a, b) => {
            const ta = Date.parse(a.fechaHoraEntrega || a.fechaHoraInicio || "");
            const tb = Date.parse(b.fechaHoraEntrega || b.fechaHoraInicio || "");
            if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
            if ((a.numeroCiclo || 0) !== (b.numeroCiclo || 0)) return (a.numeroCiclo || 0) - (b.numeroCiclo || 0);
            if ((a.numeroIntento || 0) !== (b.numeroIntento || 0)) return (a.numeroIntento || 0) - (b.numeroIntento || 0);
            return (a._ordenOriginal || 0) - (b._ordenOriginal || 0);
        });

        return {
            ...est,
            intentos: intentosOrdenados
        };
    });
}
