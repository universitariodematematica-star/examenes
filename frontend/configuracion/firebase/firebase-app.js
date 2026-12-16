import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

const firebaseConfigProduccion = {
    apiKey: "AIzaSyCXtGUPBgEMOiR-DrW3PC_NExs3cA2aUFY",
    authDomain: "constructor-examenes.firebaseapp.com",
    projectId: "constructor-examenes",
    storageBucket: "constructor-examenes.firebasestorage.app",
    messagingSenderId: "684405624734",
    appId: "1:684405624734:web:9c9fc0740cde38c878108f"
};

const firebaseConfigPreproduccion = {
    apiKey: "AIzaSyAbZPErHNWi5_YJZsE8eLvN6UagDs577PU",
    authDomain: "examenes---pruebas.firebaseapp.com",
    projectId: "examenes---pruebas",
    storageBucket: "examenes---pruebas.firebasestorage.app",
    messagingSenderId: "381210298531",
    appId: "1:381210298531:web:1b8b101d4af4176a451716"
};

const esPreproduccion =
    window.location.hostname === "examenes-preproduccion.onrender.com";

const firebaseConfig = esPreproduccion
    ? firebaseConfigPreproduccion
    : firebaseConfigProduccion;

const app = initializeApp(firebaseConfig);

export { app };
