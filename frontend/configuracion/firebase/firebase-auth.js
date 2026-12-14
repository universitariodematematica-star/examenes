import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { app } from "./firebase-app.js";

const auth = getAuth(app);

export { auth };
