import {
    initializeApp,
    getApps
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { app } from "./firebase-app.js";

const nombreAplicacion = "auth-estudiante";

const aplicacionEstudiante =
    getApps().find((aplicacion) => aplicacion.name === nombreAplicacion) ||
    initializeApp(app.options, nombreAplicacion);

const authEstudiante = getAuth(aplicacionEstudiante);

export { authEstudiante };