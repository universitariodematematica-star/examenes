require("dotenv").config();

const {
    initializeApp,
    applicationDefault,
    cert
} = require("firebase-admin/app");

let credencial;

if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const cuentaServicio = JSON.parse(
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON
    );

    credencial = cert(cuentaServicio);
} else {
    credencial = applicationDefault();
}

const app = initializeApp({
    credential: credencial,
    projectId: process.env.FIREBASE_PROJECT_ID || "constructor-examenes"
});

// Comprobación temporal y de solo lectura para el entorno aislado de preproducción.
// Se activa únicamente mediante FIREBASE_DIAGNOSTIC_READONLY=true.
if (process.env.FIREBASE_DIAGNOSTIC_READONLY === "true") {
    const { getFirestore } = require("firebase-admin/firestore");

    getFirestore(app).listCollections()
        .then(() => {
            console.log("[DIAGNOSTICO FIREBASE] Conexión de solo lectura: correcta.");
        })
        .catch((error) => {
            console.error(
                "[DIAGNOSTICO FIREBASE] Falló la consulta de solo lectura:",
                error.code || "error_sin_codigo"
            );
        });
}

module.exports = { app };
