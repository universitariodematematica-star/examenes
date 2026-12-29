import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

const firebaseConfig = {
    apiKey: "AIzaSyAbZPErHNWi5_YJZsE8eLvN6UagDs577PU",
    authDomain: "examenes---pruebas.firebaseapp.com",
    projectId: "examenes---pruebas",
    storageBucket: "examenes---pruebas.firebasestorage.app",
    messagingSenderId: "381210298531",
    appId: "1:381210298531:web:1b8b101d4af4176a451716"
};

const app = initializeApp(firebaseConfig);

export { app };
