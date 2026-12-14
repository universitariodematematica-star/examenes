import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { API_BASE as API_SERVIDOR } from "../../configuracion/api.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { crearMotorApi } from "./motor-api.js";
import { crearMotorBorradoIntentos } from "./motor-borrado-intentos.js";
import { crearMotorCatalogos } from "./motor-catalogos.js";
import { crearMotorBorradoAlumnos } from "./motor-borrado-alumnos.js";
import { crearMotorBorradoCampos } from "./motor-borrado-campos.js";
import { crearMotorBorradoExamenes } from "./motor-borrado-examenes.js";

const API_BASE = API_SERVIDOR;

const selectAlumno = document.getElementById("selectBorrarAlumno");
const selectCampo = document.getElementById("selectBorrarCampo");
const selectCampoExamen = document.getElementById("selectBorrarCampoExamen");
const selectExamen = document.getElementById("selectBorrarExamen");

const selectIntentosAlumno = document.getElementById("selectIntentosAlumno");
const selectIntentosCampo = document.getElementById("selectIntentosCampo");
const selectIntentosExamen = document.getElementById("selectIntentosExamen");
const contenedorIntentos = document.getElementById("contenedorIntentos");
const checkTodosIntentos = document.getElementById("checkTodosIntentos");
const btnBorrarIntento = document.getElementById("btnBorrarIntento");

const estadoBorrado = document.getElementById("estadoBorrado");
const { setEstado, obtenerToken, apiFetch } = crearMotorApi({
    auth,
    estadoBorrado,
    apiBase: API_BASE
});
let motorBorradoIntentos = null;



function resetSelector(selectEl, placeholder, deshabilitar = true) {
    if (!selectEl) return;
    selectEl.innerHTML = `<option value="">${placeholder}</option>`;
    selectEl.disabled = deshabilitar;
}

function resetCascadaIntentos(desdeNivel = 2) {
    if (desdeNivel <= 2) {
        resetSelector(selectIntentosCampo, "Selecciona primero un alumno...", true);
    }
    if (desdeNivel <= 3) {
        resetSelector(selectIntentosExamen, "Selecciona primero un campo de estudio...", true);
    }
    if (desdeNivel <= 4) {
        motorBorradoIntentos?.limpiarCache();

        if (contenedorIntentos) {
            contenedorIntentos.innerHTML =
                '<p class="mensaje-intentos">Selecciona primero un examen...</p>';
        }

        if (checkTodosIntentos) {
            checkTodosIntentos.checked = false;
            checkTodosIntentos.disabled = true;
        }

        if (btnBorrarIntento) btnBorrarIntento.disabled = true;
    }
}

motorBorradoIntentos = crearMotorBorradoIntentos({
    selectIntentosAlumno,
    selectIntentosCampo,
    selectIntentosExamen,
    contenedorIntentos,
    checkTodosIntentos,
    btnBorrarIntento,
    resetCascadaIntentos,
    apiFetch,
    setEstado
});
const motorCatalogos = crearMotorCatalogos({
    apiFetch,
    setEstado,
    resetSelector,
    resetCascadaIntentos,
    selectAlumno,
    selectIntentosAlumno,
    selectCampo,
    selectCampoExamen,
    selectExamen
});

const { cargarCatalogos, actualizarExamenesPorCampo } = motorCatalogos;

selectCampoExamen?.addEventListener("change", () => {
    actualizarExamenesPorCampo(selectCampoExamen.value);
});
crearMotorBorradoAlumnos({
    selectAlumno,
    apiFetch,
    setEstado,
    cargarCatalogos
});

crearMotorBorradoCampos({
    selectCampo,
    apiFetch,
    setEstado,
    cargarCatalogos
});

crearMotorBorradoExamenes({
    selectCampoExamen,
    selectExamen,
    apiFetch,
    setEstado,
    cargarCatalogos
});

onAuthStateChanged(auth, (user) => {
    if (user) {
        cargarCatalogos();
    } else {
        setEstado("Sesión no iniciada. Inicia sesión como docente para cargar los catálogos.", true);
    }
});