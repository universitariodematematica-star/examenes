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

const projectId = process.env.FIREBASE_PROJECT_ID;

if (!projectId) {
    throw new Error("Falta la variable de entorno FIREBASE_PROJECT_ID.");
}

const app = initializeApp({
    credential: credencial,
    projectId
});

module.exports = { app };
