const GRACIA_SINCRONIZACION_MS = 15 * 1000;

function normalizarRespuesta(valor) {
    if (Array.isArray(valor)) {
        return valor.map(normalizarRespuesta);
    }

    if (valor && typeof valor === "object") {
        return Object.fromEntries(
            Object.keys(valor).sort().map(clave => [
                clave,
                normalizarRespuesta(valor[clave])
            ])
        );
    }

    return valor;
}

// Decide el resultado de una operación sin escribir en Firestore.
// La ruta y las pruebas comparten esta misma función.
function evaluarOperacionRespuesta(anterior, nueva) {
    if (!nueva || !Number.isSafeInteger(nueva.revisionCliente) ||
        nueva.revisionCliente < 1 || typeof nueva.operacionId !== "string") {
        return { error: "La nueva operación tiene datos de versión inválidos." };
    }

    if (!anterior) {
        return { estado: "sincronizada", version: 1 };
    }

    if (
        !Number.isSafeInteger(anterior.revisionCliente) ||
        anterior.revisionCliente < 1 ||
        !Number.isSafeInteger(anterior.version) ||
        anterior.version < 1
    ) {
        return {
            error: "El registro anterior tiene un control de versiones inválido."
        };
    }

    if (
        nueva.revisionCliente === anterior.revisionCliente &&
        nueva.operacionId !== anterior.ultimaOperacionId
    ) {
        return {
            error: "Existe un conflicto entre operaciones con la misma revisión."
        };
    }

    if (
        nueva.operacionId === anterior.ultimaOperacionId &&
        (
            nueva.revisionCliente !== anterior.revisionCliente ||
            JSON.stringify(normalizarRespuesta(nueva.respuesta)) !==
                JSON.stringify(normalizarRespuesta(anterior.respuesta))
        )
    ) {
        return {
            error: "El identificador de operación ya fue utilizado con otra revisión o contenido."
        };
    }

    if (nueva.operacionId === anterior.ultimaOperacionId) {
        return { estado: "confirmada", version: anterior.version };
    }

    if (nueva.revisionCliente < anterior.revisionCliente) {
        return { estado: "obsoleta", version: anterior.version };
    }

    return { estado: "sincronizada", version: anterior.version + 1 };
}

function estaDentroGraciaSincronizacion(fechaFin, ahora) {
    if (
        !(fechaFin instanceof Date) ||
        !(ahora instanceof Date) ||
        !Number.isFinite(fechaFin.getTime()) ||
        !Number.isFinite(ahora.getTime())
    ) {
        return false;
    }

    return ahora.getTime() <=
        fechaFin.getTime() + GRACIA_SINCRONIZACION_MS;
}

module.exports = {
    evaluarOperacionRespuesta,
    estaDentroGraciaSincronizacion,
    GRACIA_SINCRONIZACION_MS
};
