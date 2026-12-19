export function limpiarErroresPublicacion(contenedor) {
    contenedor.replaceChildren();
    contenedor.hidden = true;
}

export function mostrarErroresPublicacion(contenedor, errores) {
    contenedor.replaceChildren();

    for (const error of errores) {
        const elemento = document.createElement("li");
        elemento.textContent = String(error);
        contenedor.appendChild(elemento);
    }

    contenedor.hidden = errores.length === 0;
}
