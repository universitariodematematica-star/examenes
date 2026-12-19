const NOMBRE_BASE_DATOS = "constructor-examenes-respuestas";
const VERSION_BASE_DATOS = 1;
const NOMBRE_ALMACEN = "respuestas_por_intento";
const VERSION_FORMATO = 1;

function validarIdentificador(valor, nombre) {
    if (
        typeof valor !== "string" ||
        !/^[A-Za-z0-9_-]{1,150}$/.test(valor)
    ) {
        throw new Error(`El identificador ${nombre} no es válido.`);
    }
}

function crearClave(cicloId, intentoId) {
    return `${cicloId}::${intentoId}`;
}

function abrirBaseDatos() {
    return new Promise((resolve, reject) => {
        if (!("indexedDB" in globalThis)) {
            reject(new Error(
                "Este navegador no permite almacenamiento local seguro para respaldar las respuestas."
            ));
            return;
        }

        const solicitud = indexedDB.open(
            NOMBRE_BASE_DATOS,
            VERSION_BASE_DATOS
        );

        solicitud.onupgradeneeded = () => {
            const baseDatos = solicitud.result;

            if (!baseDatos.objectStoreNames.contains(NOMBRE_ALMACEN)) {
                baseDatos.createObjectStore(NOMBRE_ALMACEN, {
                    keyPath: "clave"
                });
            }
        };

        solicitud.onsuccess = () => {
            const baseDatos = solicitud.result;
            baseDatos.onversionchange = () => baseDatos.close();
            resolve(baseDatos);
        };

        solicitud.onerror = () => reject(
            solicitud.error || new Error(
                "No se pudo abrir el almacenamiento local de respuestas."
            )
        );

        solicitud.onblocked = () => reject(new Error(
            "El almacenamiento local está ocupado por otra pestaña. Cierra las otras pestañas del examen y vuelve a intentarlo."
        ));
    });
}

function ejecutarTransaccion(baseDatos, modo, ejecutar) {
    return new Promise((resolve, reject) => {
        const transaccion = baseDatos.transaction(
            NOMBRE_ALMACEN,
            modo
        );
        const almacen = transaccion.objectStore(NOMBRE_ALMACEN);
        let resultado;

        try {
            resultado = ejecutar(almacen);
        } catch (error) {
            transaccion.abort();
            reject(error);
            return;
        }

        transaccion.oncomplete = () => resolve(resultado);
        transaccion.onerror = () => reject(
            transaccion.error || new Error(
                "No se pudo completar la operación de almacenamiento local."
            )
        );
        transaccion.onabort = () => reject(
            transaccion.error || new Error(
                "La operación de almacenamiento local fue cancelada."
            )
        );
    });
}

function normalizarRespuestas(respuestas) {
    if (!Array.isArray(respuestas)) {
        throw new Error("Las respuestas locales no tienen un formato válido.");
    }

    const ids = new Set();

    return respuestas.map(item => {
        if (
            !item ||
            typeof item.preguntaId !== "string" ||
            !/^[A-Za-z0-9_-]{1,150}$/.test(item.preguntaId) ||
            ids.has(item.preguntaId) ||
            !Number.isSafeInteger(item.revisionCliente) ||
            item.revisionCliente < 1 ||
            typeof item.operacionId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.operacionId) ||
            !Object.prototype.hasOwnProperty.call(item, "respuesta")
        ) {
            throw new Error("Una respuesta local contiene datos incompletos o inválidos.");
        }

        ids.add(item.preguntaId);

        let respuestaSerializada;
        try {
            respuestaSerializada = JSON.stringify(item.respuesta);
        } catch (error) {
            throw new Error("Una respuesta no se puede guardar en el respaldo local.");
        }

        if (
            respuestaSerializada === undefined ||
            respuestaSerializada.length > 100000
        ) {
            throw new Error("Una respuesta supera el tamaño permitido para el respaldo local.");
        }

        return {
            preguntaId: item.preguntaId,
            revisionCliente: item.revisionCliente,
            operacionId: item.operacionId,
            respuesta: JSON.parse(respuestaSerializada)
        };
    });
}

export function crearMotorRespaldoRespuestasLocal() {
    let promesaBaseDatos = null;
    let colaEscrituras = Promise.resolve();

    function obtenerBaseDatos() {
        if (!promesaBaseDatos) {
            promesaBaseDatos = abrirBaseDatos().catch(error => {
                promesaBaseDatos = null;
                throw error;
            });
        }

        return promesaBaseDatos;
    }

    async function guardar(datos) {
        const {
            cicloId,
            intentoId,
            estudianteUid,
            respuestas
        } = datos || {};

        validarIdentificador(cicloId, "del ciclo");
        validarIdentificador(intentoId, "del intento");

        if (
            typeof estudianteUid !== "string" ||
            !estudianteUid.trim()
        ) {
            throw new Error("No se pudo identificar al estudiante del respaldo local.");
        }

        const respuestasNormalizadas = normalizarRespuestas(respuestas);
        const registro = {
            clave: crearClave(cicloId, intentoId),
            versionFormato: VERSION_FORMATO,
            cicloId,
            intentoId,
            estudianteUid,
            fechaActualizacion: new Date().toISOString(),
            respuestas: respuestasNormalizadas
        };

        const tamanoTotal = JSON.stringify(registro).length;
        if (tamanoTotal > 10 * 1024 * 1024) {
            throw new Error("El respaldo de respuestas supera el límite local de 10 MB.");
        }

        const operacion = colaEscrituras.then(async () => {
            const baseDatos = await obtenerBaseDatos();
            await ejecutarTransaccion(baseDatos, "readwrite", almacen => {
                almacen.put(registro);
            });
            return {
                guardado: true,
                totalRespuestas: respuestasNormalizadas.length,
                fechaActualizacion: registro.fechaActualizacion
            };
        });

        colaEscrituras = operacion.catch(() => {});
        return operacion;
    }

    async function obtener(datos) {
        const {
            cicloId,
            intentoId,
            estudianteUid
        } = datos || {};

        validarIdentificador(cicloId, "del ciclo");
        validarIdentificador(intentoId, "del intento");

        if (
            typeof estudianteUid !== "string" ||
            !estudianteUid.trim()
        ) {
            throw new Error("No se pudo identificar al estudiante del respaldo local.");
        }

        await colaEscrituras;
        const baseDatos = await obtenerBaseDatos();

        return new Promise((resolve, reject) => {
            const transaccion = baseDatos.transaction(
                NOMBRE_ALMACEN,
                "readonly"
            );
            const solicitud = transaccion.objectStore(NOMBRE_ALMACEN).get(
                crearClave(cicloId, intentoId)
            );

            solicitud.onsuccess = () => {
                const registro = solicitud.result;

                if (!registro || registro.estudianteUid !== estudianteUid) {
                    resolve(null);
                    return;
                }

                if (
                    registro.versionFormato !== VERSION_FORMATO ||
                    !Array.isArray(registro.respuestas)
                ) {
                    reject(new Error(
                        "El respaldo local tiene una versión o estructura no compatible."
                    ));
                    return;
                }

                resolve(registro);
            };

            solicitud.onerror = () => reject(
                solicitud.error || new Error(
                    "No se pudo leer el respaldo local de respuestas."
                )
            );
        });
    }

    async function eliminar(datos) {
        const {
            cicloId,
            intentoId,
            estudianteUid
        } = datos || {};

        validarIdentificador(cicloId, "del ciclo");
        validarIdentificador(intentoId, "del intento");

        if (
            typeof estudianteUid !== "string" ||
            !estudianteUid.trim()
        ) {
            throw new Error("No se pudo identificar al estudiante del respaldo local.");
        }

        await colaEscrituras;
        const baseDatos = await obtenerBaseDatos();

        return new Promise((resolve, reject) => {
            const transaccion = baseDatos.transaction(
                NOMBRE_ALMACEN,
                "readwrite"
            );
            const almacen = transaccion.objectStore(NOMBRE_ALMACEN);
            const clave = crearClave(cicloId, intentoId);
            const solicitud = almacen.get(clave);

            solicitud.onsuccess = () => {
                const registro = solicitud.result;

                if (registro && registro.estudianteUid === estudianteUid) {
                    almacen.delete(clave);
                }
            };

            solicitud.onerror = () => reject(
                solicitud.error || new Error(
                    "No se pudo comprobar el respaldo local antes de eliminarlo."
                )
            );

            transaccion.oncomplete = () => resolve({ eliminado: true });
            transaccion.onerror = () => reject(
                transaccion.error || new Error(
                    "No se pudo eliminar el respaldo local."
                )
            );
            transaccion.onabort = () => reject(
                transaccion.error || new Error(
                    "La eliminación del respaldo local fue cancelada."
                )
            );
        });
    }

    async function esperarEscrituras() {
        await colaEscrituras;
    }

    return {
        guardar,
        obtener,
        eliminar,
        esperarEscrituras
    };
}
