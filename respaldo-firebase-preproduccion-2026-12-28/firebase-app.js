import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

const firebaseConfig = {
    apiKey: "AIzaSyCXtGUPBgEMOiR-DrW3PC_NExs3cA2aUFY",
    authDomain: "constructor-examenes.firebaseapp.com",
    projectId: "constructor-examenes",
    storageBucket: "constructor-examenes.firebasestorage.app",
    messagingSenderId: "684405624734",
    appId: "1:684405624734:web:9c9fc0740cde38c878108f"
};

const app = initializeApp(firebaseConfig);

export { app };
