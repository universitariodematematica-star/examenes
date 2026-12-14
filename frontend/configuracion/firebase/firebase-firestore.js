import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { app } from "./firebase-app.js";

const db = getFirestore(app);

export { db };
