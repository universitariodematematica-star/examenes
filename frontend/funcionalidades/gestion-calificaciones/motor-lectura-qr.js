export async function extraerIdentificadoresDesdeFotografia(archivo) {
    if (typeof window.jsQR !== "function") {
        throw new Error("El lector QR no está disponible. Recarga la página e inténtalo nuevamente.");
    }

    if (!archivo) {
        throw new Error("No se seleccionó ninguna fotografía.");
    }

    const tiposPermitidos = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!tiposPermitidos.includes(archivo.type.toLowerCase())) {
        throw new Error("Formato no compatible. Selecciona una imagen JPG, PNG o WEBP.");
    }

    if (archivo.size > 15 * 1024 * 1024) {
        throw new Error("La fotografía supera el límite de 15 MB.");
    }

    let imagenBitmap;

    try {
        imagenBitmap = await createImageBitmap(archivo);
    } catch (error) {
        throw new Error("No se pudo abrir la fotografía. Comprueba que sea una imagen JPG, PNG o WEBP válida.");
    }

    try {
        const dimensionMaxima = 2400;

        const escala = Math.min(
            1,
            dimensionMaxima / Math.max(
                imagenBitmap.width,
                imagenBitmap.height
            )
        );

        const ancho = Math.max(
            1,
            Math.round(imagenBitmap.width * escala)
        );

        const alto = Math.max(
            1,
            Math.round(imagenBitmap.height * escala)
        );

        const canvas = document.createElement("canvas");

        canvas.width = ancho;
        canvas.height = alto;

        const contexto = canvas.getContext("2d", {
            willReadFrequently: true
        });

        if (!contexto) {
            throw new Error("No se pudo preparar la imagen para leer el QR.");
        }

        contexto.drawImage(
            imagenBitmap,
            0,
            0,
            ancho,
            alto
        );

        const imagen = contexto.getImageData(
            0,
            0,
            ancho,
            alto
        );

        const lectura = window.jsQR(
            imagen.data,
            imagen.width,
            imagen.height,
            {
                inversionAttempts: "attemptBoth"
            }
        );

        if (!lectura || !lectura.data) {
            throw new Error("No se encontró un QR legible en la fotografía. Prueba con una imagen más nítida, completa y bien iluminada.");
        }

        let datos;

        try {
            datos = JSON.parse(lectura.data);
        } catch (error) {
            throw new Error("El QR no contiene un formato válido de identificación de intentos.");
        }

        if (
            !datos ||
            datos.aplicacion !== "constructor-examenes" ||
            datos.tipo !== "intento" ||
            datos.version !== 1 ||
            typeof datos.cicloId !== "string" ||
            typeof datos.intentoId !== "string"
        ) {
            throw new Error("El QR no corresponde a una tarjeta válida del Constructor de Exámenes.");
        }

        const formatoId = /^[A-Za-z0-9_-]{1,150}$/;

        if (
            !formatoId.test(datos.cicloId) ||
            !formatoId.test(datos.intentoId)
        ) {
            throw new Error("El QR contiene identificadores con formato no válido.");
        }

        return {
            cicloId: datos.cicloId,
            intentoId: datos.intentoId
        };
    } finally {
        imagenBitmap.close();
    }
}
