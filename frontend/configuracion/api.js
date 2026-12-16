const hostname = window.location.hostname;

export const API_BASE =
    hostname === "localhost" || hostname === "127.0.0.1"
        ? "http://localhost:3112"
        : hostname === "examenes-preproduccion.onrender.com"
            ? "https://examenes-api-preproduccion.onrender.com"
            : "https://examenes-002h.onrender.com";