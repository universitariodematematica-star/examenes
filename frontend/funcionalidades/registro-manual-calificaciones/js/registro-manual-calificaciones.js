import { inicializarSeleccionCampoEstudio } from "./modulos/campos-estudio.js";
import { inicializarSeleccionGrupos } from "./modulos/grupos.js";

/**
 * Punto de entrada de Registro manual de calificaciones.
 * Cada módulo administra su propia consulta de selección.
 */
inicializarSeleccionCampoEstudio();
inicializarSeleccionGrupos();
