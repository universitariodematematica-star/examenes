import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { db } from "../../configuracion/firebase/firebase-firestore.js";

const ID_FRANJA = "identificacion-docente";

function mostrarIdentificacion(nombreCompleto) {
    let franja = document.getElementById(ID_FRANJA);

    if (!franja) {
        franja = document.createElement("div");
        franja.id = ID_FRANJA;
        franja.setAttribute("aria-label", "Identificación del docente");

        franja.style.boxSizing = "border-box";
        franja.style.width = "min(1120px, calc(100% - 40px))";
        franja.style.margin = "16px auto 0";
        franja.style.padding = "11px 16px";
        franja.style.border = "1px solid #dce8e6";
        franja.style.borderRadius = "10px";
        franja.style.background = "#f0f8f7";
        franja.style.color = "#344b49";
        franja.style.fontFamily = "Inter, Arial, sans-serif";
        franja.style.fontSize = "14px";
        franja.style.lineHeight = "1.5";

        const etiqueta = document.createElement("span");
        etiqueta.textContent = "Docente: ";
        etiqueta.style.fontWeight = "500";

        const nombre = document.createElement("strong");
        nombre.id = "nombre-identificacion-docente";
        nombre.style.fontWeight = "700";

        franja.append(etiqueta, nombre);
        document.querySelector('main')?.prepend(franja);
    }

    const elementoNombre = document.getElementById("nombre-identificacion-docente");

    if (elementoNombre) {
        elementoNombre.textContent = nombreCompleto;
    }
}

onAuthStateChanged(auth, async (usuario) => {
    if (!usuario) {
        document.getElementById(ID_FRANJA)?.remove();
        return;
    }

    try {
        const referencia = doc(db, "usuarios", usuario.uid);
        const resultado = await getDoc(referencia);

        if (auth.currentUser?.uid !== usuario.uid) {
            return;
        }

        if (!resultado.exists()) {
            document.getElementById(ID_FRANJA)?.remove();
            console.warn("[identificacion-docente] No se encontró el perfil del docente.");
            return;
        }

        const perfil = resultado.data();
        const nombre = String(perfil.nombre || "").trim();
        const apellido = String(perfil.apellido || "").trim();
        const nombreCompleto = [nombre, apellido].filter(Boolean).join(" ");

        if (!nombreCompleto) {
            document.getElementById(ID_FRANJA)?.remove();
            console.warn("[identificacion-docente] El perfil no contiene nombre y apellido.");
            return;
        }

        mostrarIdentificacion(nombreCompleto);

    } catch (error) {
        console.error("[identificacion-docente] No se pudo consultar el perfil:", error);
    }
});