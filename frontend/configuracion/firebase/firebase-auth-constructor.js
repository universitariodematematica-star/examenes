import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
    getAuth,
    connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { app } from "./firebase-app.js";

const modoPruebas =
    new URLSearchParams(window.location.search).get("modoPruebas") === "emuladores" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname);

const appAutenticacion = modoPruebas
    ? initializeApp(app.options, "constructor-examenes-emulador")
    : app;

const auth = getAuth(appAutenticacion);

if (modoPruebas) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
        disableWarnings: true
    });
}

export { auth, modoPruebas };