function convertirFecha(valor) {
    if (!valor) return null;

    let fecha;

    if (typeof valor.toDate === "function") {
        fecha = valor.toDate();
    } else if (valor instanceof Date) {
        fecha = valor;
    } else {
        fecha = new Date(valor);
    }

    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

module.exports = {
    convertirFecha
};
