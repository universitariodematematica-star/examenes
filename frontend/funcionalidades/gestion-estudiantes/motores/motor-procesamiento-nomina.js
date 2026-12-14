import { API_BASE } from "../../../configuracion/api.js";

const API_REGISTRO_MASIVO =
    API_BASE + "/api/docente/estudiantes/masivo";

export function crearMotorProcesamientoNomina({
    archivoNomina,
    etiquetaArchivo,
    botonProcesar,
    estadoProcesamiento,
    esperarSesion
}) {
function normalizarEncabezado(valor) {
    return String(valor || "")
        .trim()
        .toLocaleLowerCase("es")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

async function leerNomina() {
    const archivo = archivoNomina.files[0];

    if (!archivo) {
        throw new Error("Primero debes seleccionar un archivo Excel o CSV.");
    }

    const XLSX = await import(
        "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs"
    );

    const datos = await archivo.arrayBuffer();

    const libro = XLSX.read(datos, {
        type: "array",
        raw: true,
        cellText: false
    });

    const nombreHoja = libro.SheetNames[0];

    if (!nombreHoja) {
        throw new Error("El archivo no contiene ninguna hoja de cálculo.");
    }

    const hoja = libro.Sheets[nombreHoja];

    const filas = XLSX.utils.sheet_to_json(hoja, {
        header: 1,
        defval: "",
        raw: true,
        blankrows: false
    });

    if (filas.length < 2) {
        throw new Error("El archivo no contiene registros de estudiantes.");
    }

    const encabezadosEsperados = [
        "nombres",
        "apellidos",
        "cedula de identidad",
        "correo electronico"
    ];

    const encabezados = filas[0].map(normalizarEncabezado);

    const encabezadosValidos =
        encabezados.length === encabezadosEsperados.length ||
        encabezados.length === encabezadosEsperados.length + 1;

    if (
        !encabezadosValidos ||
        encabezadosEsperados.some((valor, indice) =>
            encabezados[indice] !== valor
        ) ||
        (
            encabezados.length === encabezadosEsperados.length + 1 &&
            encabezados[4] !== "id de candidato"
        )
    ) {
        throw new Error(
            "Los encabezados deben ser Nombres, Apellidos, Cédula de identidad y Correo electrónico, en ese orden. Opcionalmente puede incluirse ID de candidato como quinta columna."
        );
    }

    const cedulas = new Set();
    const correos = new Set();
    const idsCandidatos = new Set();
    const estudiantes = [];
    const errores = [];

    for (let indice = 1; indice < filas.length; indice++) {
        const fila = filas[indice];
        const numeroFila = indice + 1;

        const nombres = String(fila[0] ?? "").trim().replace(/\s+/g, " ");
        const apellidos = String(fila[1] ?? "").trim().replace(/\s+/g, " ");

        const celdaCedula = fila[2];

        if (typeof celdaCedula === "number") {
            errores.push(
                `Fila ${numeroFila}: la cédula debe estar almacenada como texto.`
            );
            continue;
        }

        const cedula = String(celdaCedula ?? "").trim();

        const correoElectronico = String(fila[3] ?? "")
            .trim()
            .toLowerCase();

        const candidatoId = encabezados.length === 5
            ? fila[4]
            : null;

        if (
            encabezados.length === 5 &&
            (
                typeof candidatoId !== "string" ||
                !candidatoId.trim() ||
                candidatoId.trim().length > 150
            )
        ) {
            errores.push(
                `Fila ${numeroFila}: el ID de candidato está vacío o no es válido.`
            );
            continue;
        }

        if (!nombres || !apellidos || !cedula || !correoElectronico) {
            errores.push(`Fila ${numeroFila}: hay campos obligatorios vacíos.`);
            continue;
        }

        if (nombres.length > 80 || apellidos.length > 80) {
            errores.push(`Fila ${numeroFila}: nombres o apellidos demasiado largos.`);
            continue;
        }

        if (cedula.length < 6 || cedula.length > 30) {
            errores.push(
                `Fila ${numeroFila}: la cédula debe tener entre 6 y 30 caracteres.`
            );
            continue;
        }

        if (correoElectronico.length > 254) {
            errores.push(`Fila ${numeroFila}: el correo supera 254 caracteres.`);
            continue;
        }

        const formatoCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!formatoCorreo.test(correoElectronico)) {
            errores.push(`Fila ${numeroFila}: el correo electrónico no es válido.`);
            continue;
        }

        if (cedulas.has(cedula)) {
            errores.push(`Fila ${numeroFila}: la cédula ${cedula} está repetida.`);
            continue;
        }

        if (correos.has(correoElectronico)) {
            errores.push(`Fila ${numeroFila}: el correo ${correoElectronico} está repetido.`);
            continue;
        }

        const idCandidatoNormalizado = candidatoId === null
            ? null
            : candidatoId.trim();

        if (
            idCandidatoNormalizado !== null &&
            idsCandidatos.has(idCandidatoNormalizado)
        ) {
            errores.push(
                `Fila ${numeroFila}: el ID de candidato está repetido.`
            );
            continue;
        }

        cedulas.add(cedula);
        correos.add(correoElectronico);

        if (idCandidatoNormalizado !== null) {
            idsCandidatos.add(idCandidatoNormalizado);
        }

        estudiantes.push({
            nombres,
            apellidos,
            cedula,
            correoElectronico,
            candidatoId: idCandidatoNormalizado
        });
    }

    return {
        estudiantes,
        errores,
        totalFilas: filas.length - 1
    };
}

async function procesarNomina() {
    botonProcesar.disabled = true;
    estadoProcesamiento.textContent = "Leyendo y validando el archivo...";

    const resultadosAcumulados = [];
    let totalEstudiantes = 0;
    let lotesCompletados = 0;

    try {
        const resultado = await leerNomina();

        if (resultado.errores.length > 0) {
            estadoProcesamiento.textContent =
                `Se encontraron ${resultado.errores.length} errores en ${resultado.totalFilas} filas. No se procesará la nómina. ` +
                resultado.errores.slice(0, 8).join(" ");

            if (resultado.errores.length > 8) {
                estadoProcesamiento.textContent +=
                    ` Se muestran 8 de ${resultado.errores.length} errores.`;
            }

            return;
        }

        totalEstudiantes = resultado.estudiantes.length;

        const usuario = await esperarSesion();

        if (!usuario) {
            throw new Error("Debes iniciar sesión para registrar estudiantes.");
        }

        const token = await usuario.getIdToken();

        const TAMANO_LOTE_NOMINA = 50;
        const totalLotes = Math.ceil(
            totalEstudiantes / TAMANO_LOTE_NOMINA
        );

        estadoProcesamiento.textContent =
            `Nómina válida: ${totalEstudiantes} estudiantes. Iniciando registro en ${totalLotes} lotes...`;

        for (
            let inicio = 0;
            inicio < totalEstudiantes;
            inicio += TAMANO_LOTE_NOMINA
        ) {
            const lote = resultado.estudiantes.slice(
                inicio,
                inicio + TAMANO_LOTE_NOMINA
            ).map((estudiante, indice) => ({
                ...estudiante,
                filaExcel: inicio + indice + 2
            }));

            const numeroLote = lotesCompletados + 1;

            estadoProcesamiento.textContent =
                `Procesando lote ${numeroLote} de ${totalLotes}. ` +
                `${Math.min(inicio + lote.length, totalEstudiantes)} de ${totalEstudiantes} estudiantes enviados...`;

            const respuesta = await fetch(API_REGISTRO_MASIVO, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    estudiantes: lote
                })
            });

            const datosRespuesta = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(
                    datosRespuesta.error ||
                    datosRespuesta.mensaje ||
                    `Error HTTP ${respuesta.status} en el lote ${numeroLote}.`
                );
            }

            resultadosAcumulados.push(...datosRespuesta.resultados);
            lotesCompletados++;

            const creados = resultadosAcumulados.filter(
                estudiante => estudiante.estado === "creado"
            ).length;

            estadoProcesamiento.textContent =
                `Lote ${lotesCompletados} de ${totalLotes} completado. ` +
                `${resultadosAcumulados.length} de ${totalEstudiantes} estudiantes procesados. ` +
                `${creados} cuentas creadas.`;
        }

        const creados = resultadosAcumulados.filter(
            estudiante => estudiante.estado === "creado"
        ).length;

        const noCreados = resultadosAcumulados.length - creados;

        console.table(resultadosAcumulados);

        estadoProcesamiento.textContent =
            `Proceso finalizado. Total: ${totalEstudiantes}. ` +
            `Cuentas creadas: ${creados}. ` +
            `No creadas: ${noCreados}.`;

    } catch (error) {
        console.error("Error al procesar la nómina:", error);
        console.table(resultadosAcumulados);

        const creados = resultadosAcumulados.filter(
            estudiante => estudiante.estado === "creado"
        ).length;

        estadoProcesamiento.textContent =
            `El proceso se detuvo después de ${lotesCompletados} lotes. ` +
            `Resultados confirmados: ${resultadosAcumulados.length} de ${totalEstudiantes}. ` +
            `Cuentas creadas: ${creados}. Motivo: ${error.message}`;
    } finally {
        botonProcesar.disabled = false;
    }
}
archivoNomina.addEventListener("change", () => {
    const archivoSeleccionado = archivoNomina.files[0];

    etiquetaArchivo.textContent = archivoSeleccionado
        ? archivoSeleccionado.name
        : "Ningún archivo seleccionado";
});


botonProcesar.addEventListener("click", procesarNomina);
}