export const API_BASE =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
        ? "http://localhost:3112"
        : "https://examenes-api-preproduccion.onrender.com";