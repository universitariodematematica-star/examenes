import { auth } from "../../configuracion/firebase/firebase-auth.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { crearMotorRegistroIndividual } from "./motores/motor-registro-individual.js";
import { crearMotorDescargaCandidatos } from "./motores/motor-descarga-candidatos.js";
import { crearMotorProcesamientoNomina } from "./motores/motor-procesamiento-nomina.js";
const archivoNomina = document.getElementById("archivo");
const etiquetaArchivo = document.getElementById("nombre-archivo");
const botonProcesar = document.getElementById("procesar-nomina");
const estadoProcesamiento = document.getElementById("estado-procesamiento");

const botonDescarga = document.getElementById("descargar-candidatos");
const estadoDescarga = document.getElementById("estado-descarga");

const botonCopiarEnlace = document.getElementById("copiar-enlace-inscripcion");
const estadoEnlaceInscripcion = document.getElementById("estado-enlace-inscripcion");

botonCopiarEnlace.addEventListener("click", async () => {
    const enlaceInscripcion = "https://universitariodematematica-star.github.io/examenes/funcionalidades/registro-candidatos/registro-candidatos.html";

    try {
        await navigator.clipboard.writeText(enlaceInscripcion);
        estadoEnlaceInscripcion.textContent = "Enlace copiado correctamente.";
    } catch (error) {
        estadoEnlaceInscripcion.textContent = "No se pudo copiar el enlace. Comprueba los permisos del navegador.";
    }
});

const formularioIndividual = document.getElementById("formulario-individual");
const campoNombres = document.getElementById("nombres");
const campoApellidos = document.getElementById("apellidos");
const campoCedula = document.getElementById("cedula");
const campoCorreo = document.getElementById("correo");
const botonRegistrar = document.getElementById("registrar-estudiante");
const estadoRegistro = document.getElementById("estado-registro");






function esperarSesion() {
    return new Promise((resolve, reject) => {
        const cancelar = onAuthStateChanged(
            auth,
            (usuario) => {
                cancelar();
                resolve(usuario);
            },
            reject
        );
    });
}
crearMotorRegistroIndividual({
    formularioIndividual,
    campoNombres,
    campoApellidos,
    campoCedula,
    campoCorreo,
    botonRegistrar,
    estadoRegistro,
    esperarSesion
});
crearMotorDescargaCandidatos({
    botonDescarga,
    estadoDescarga,
    esperarSesion
});
crearMotorProcesamientoNomina({
    archivoNomina,
    etiquetaArchivo,
    botonProcesar,
    estadoProcesamiento,
    esperarSesion
});












