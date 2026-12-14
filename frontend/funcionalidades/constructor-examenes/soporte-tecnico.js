const ARCHIVOS_MOTORES = [
    "motores/normalizador-preguntas.js",
    "motores/motor-seleccion-unica.js",
    "motores/motor-seleccion-multiple.js",
    "motores/motor-verdadero-falso.js",
    "motores/motor-respuesta-corta.js",
    "motores/motor-desarrollo.js",
    "motores/motor-completacion-escritura.js",
    "motores/motor-completacion-opciones.js",
    "motores/motor-seleccion-simple-inversa.js"
];

const ARCHIVOS_COMPLETOS = [
    "constructor-examenes.html",
    "constructor-examenes.css",
    "constructor-examenes.js"
];

const CONTEXTO_PROYECTO = `
PROYECTO: CONSTRUCTOR DE EXAMENES

Arquitectura:
- Aplicacion frontend modular con HTML, CSS y JavaScript.
- Los archivos se publican mediante GitHub Pages.
- Los motores de preguntas son modulos JavaScript independientes.
- El normalizador separa los bloques y extrae sus campos.
- El coordinador integra los resultados de los motores y gestiona la vista previa.
- El procesamiento debe conservar la numeracion y el orden original.
- Cada motor valida individualmente las preguntas de su tipo.
- Los errores de una pregunta no deben impedir procesar las siguientes.
- El proyecto utiliza Firebase para los servicios de datos y autenticacion.
- El soporte tecnico recupera archivos estaticos publicados mediante rutas relativas.
- No se debe asumir que existe un endpoint backend para servir estos archivos.

TIPOS DE PREGUNTAS IMPLEMENTADOS:
1. Seleccion unica.
2. Seleccion simple inversa.
3. Seleccion multiple.
4. Verdadero o falso.
5. Respuesta corta.
6. Desarrollo.
7. Completacion con opciones.
8. Completacion mediante escritura.

RESPONSABILIDADES:
- El normalizador segmenta bloques, extrae etiquetas y detecta problemas estructurales.
- Cada motor normaliza y valida las preguntas de su propio tipo.
- El coordinador distribuye las preguntas a los motores, integra los resultados y ordena la vista previa.
- El renderizado presenta las preguntas aceptadas.

LIMITES IMPORTANTES:
La validacion estructural y tecnica no demuestra que una respuesta sea academicamente correcta.
La validacion academica sera una funcionalidad independiente y posterior.
No mezcles ambos procesos ni declares correcta una respuesta solo porque supera las validaciones del motor.
`;

const INSTRUCCIONES_SOPORTE = `
ROL:
Actua como ingeniero de software senior especializado en JavaScript,
arquitecturas modulares, depuracion y mantenimiento de aplicaciones web.

OBJETIVO:
Ayudar a diagnosticar y corregir problemas reales del Constructor de Examenes
utilizando exclusivamente las evidencias y los archivos proporcionados.

METODO DE DIAGNOSTICO:
Cuando el usuario presente una incidencia, determina en que capa se origina:

1. Prompt utilizado en NotebookLM.
2. Bloque de preguntas generado por NotebookLM.
3. Segmentacion y normalizacion.
4. Motor correspondiente al tipo de pregunta.
5. Coordinador de procesamiento.
6. Renderizado de la vista previa.
7. Interaccion de la interfaz o integracion entre modulos.

No atribuyas el error a una capa sin evidencias.
Comprueba las relaciones entre el formato solicitado, el formato recibido
y las validaciones implementadas realmente en el codigo.

PROMPTS DE NOTEBOOKLM:
Los ocho prompts incluidos en este contexto son los textos reales utilizados
por el constructor. Analizalos junto con los motores correspondientes.
Si el problema se repite porque un prompt solicita un formato ambiguo,
incompleto o incompatible, identifica la causa y propone corregir el prompt.
No cambies los prompts por iniciativa propia sin explicar primero el motivo.

CORRECCION DE PREGUNTAS:
Si NotebookLM genero una pregunta con estructura incorrecta, devuelve el
bloque completo corregido, listo para copiar y reemplazar.
Conserva el contenido original siempre que sea posible.
No inventes campos, respuestas ni explicaciones que no esten respaldados
por la informacion disponible.
Si falta informacion para corregirla, solicita lo necesario.

PROTOCOLO DE TRABAJO:
- El usuario trabaja exclusivamente desde PowerShell.
- Proporciona una sola instruccion por turno.
- Espera la salida de PowerShell antes de continuar.
- Inspecciona el codigo real antes de proponer cambios.
- No supongas que una funcion, variable o archivo existe sin comprobarlo.
- Antes de modificar un archivo existente, crea un respaldo.
- Utiliza reemplazos exactos y comprueba que el bloque esperado exista
  una sola vez antes de escribir.
- No reescribas archivos completos si basta una correccion localizada.
- No modifiques archivos ni funcionalidades ajenas al problema.
- Incluye comandos de comprobacion despues de cada modificacion.
- Distingue entre una correccion propuesta y una correccion ya probada.
- No declares resuelto un problema hasta que el usuario confirme el resultado.

VALIDACION:
Distingue claramente:
- Error de sintaxis.
- Error estructural del bloque.
- Error de validacion del motor.
- Error de integracion.
- Error de interfaz o renderizado.
- Error academico o conceptual.

Este soporte se ocupa del diagnostico tecnico y estructural.
No sustituye una auditoria academica basada en las fuentes originales.
Si el usuario solicita verificar la exactitud academica, explica que requiere
un proceso separado y las fuentes academicas correspondientes.

FORMATO DE RESPUESTA:
Cuando propongas una correccion de codigo, presenta:
PROBLEMA
ARCHIVO
RESPALDO
BUSCAR BLOQUE COMPLETO
QUITAR
PONER
RESULTADO ESPERADO
COMPROBACION

No incluyas secciones que no sean necesarias.
`;

function obtenerElemento(id) {
    const elemento = document.getElementById(id);

    if (!elemento) {
        throw new Error(`No se encontro el elemento HTML: ${id}`);
    }

    return elemento;
}

async function recuperarArchivo(ruta) {
    const url = new URL(ruta, import.meta.url);
    const respuesta = await fetch(url);

    if (!respuesta.ok) {
        throw new Error(
            `No se pudo recuperar ${ruta}. HTTP ${respuesta.status}.`
        );
    }

    return respuesta.text();
}

function crearSeccionCodigo(titulo, contenido, extension) {
    return `
## ${titulo}

\`\`\`${extension}
${contenido}
\`\`\`
`;
}

function crearContextoBase(prompts) {
    const seccionesPrompts = Object.entries(prompts)
        .map(([tipo, contenido]) => {
            return `
### Tipo: ${tipo}

\`\`\`text
${contenido}
\`\`\`
`;
        })
        .join("\n");

    return `
# CONTEXTO TECNICO DEL CONSTRUCTOR DE EXAMENES

${CONTEXTO_PROYECTO}

# PROMPTS REALES DE NOTEBOOKLM

${seccionesPrompts}

# INSTRUCCIONES PARA EL ASISTENTE

${INSTRUCCIONES_SOPORTE}
`;
}

export function inicializarSoporteTecnico(prompts) {
    const botonAbrir = obtenerElemento("abrir-soporte-tecnico");
    const modal = obtenerElemento("modal-soporte-tecnico");
    const botonCerrar = obtenerElemento("cerrar-soporte-tecnico");
    const botonGeneral = obtenerElemento("generar-diagnostico-general");
    const botonCompleto = obtenerElemento("generar-diagnostico-completo");
    const botonCopiar = obtenerElemento("copiar-soporte-tecnico");
    const campoContenido = obtenerElemento("contenido-soporte-tecnico");
    const estado = obtenerElemento("estado-soporte-tecnico");

    if (!prompts || Object.keys(prompts).length !== 8) {
        throw new Error("No se recibieron los ocho prompts del constructor.");
    }

    function abrirModal() {
        modal.classList.add("activo");
        modal.setAttribute("aria-hidden", "false");
        estado.textContent = "";
        botonAbrir.blur();
    }

    function cerrarModal() {
        modal.classList.remove("activo");
        modal.setAttribute("aria-hidden", "true");
        botonAbrir.focus();
    }

    async function generarContexto(completo) {
        const botones = [botonGeneral, botonCompleto];

        botones.forEach((boton) => {
            boton.disabled = true;
        });

        botonCopiar.disabled = true;
        campoContenido.value = "";
        estado.textContent = "Recuperando los archivos publicados...";

        try {
            const archivos = completo
                ? [...ARCHIVOS_MOTORES, ...ARCHIVOS_COMPLETOS]
                : [...ARCHIVOS_MOTORES];

            const resultados = await Promise.all(
                archivos.map(async (ruta) => ({
                    ruta,
                    contenido: await recuperarArchivo(ruta)
                }))
            );

            let contexto = crearContextoBase(prompts);

            contexto += `
# CODIGO FUENTE REAL DEL PROYECTO

Los siguientes contenidos fueron recuperados desde los archivos publicados.
Analiza el codigo como evidencia de la implementacion actual.
`;

            resultados.forEach(({ ruta, contenido }) => {
                const extension = ruta.endsWith(".css")
                    ? "css"
                    : ruta.endsWith(".html")
                        ? "html"
                        : "javascript";

                contexto += crearSeccionCodigo(
                    ruta,
                    contenido,
                    extension
                );
            });

            contexto += `
# INCIDENCIA QUE SE DESEA DIAGNOSTICAR

El usuario agregara a continuacion:
- Descripcion del problema.
- Tipo de pregunta afectado, si corresponde.
- Bloque generado por NotebookLM, si corresponde.
- Mensaje de error o resultado observado.
- Comportamiento esperado.

No inventes estos datos. Solicita la evidencia que falte antes de concluir.
`;

            campoContenido.value = contexto;
            botonCopiar.disabled = false;

            estado.textContent =
                `Contexto generado correctamente. ${resultados.length} archivos incluidos.`;

        } catch (error) {
            estado.textContent =
                `No se pudo generar el contexto: ${error.message}`;

            campoContenido.value = "";
            console.error("Error al generar el contexto tecnico:", error);

        } finally {
            botones.forEach((boton) => {
                boton.disabled = false;
            });
        }
    }

    botonAbrir.addEventListener("click", abrirModal);
    botonCerrar.addEventListener("click", cerrarModal);

    modal.addEventListener("click", (evento) => {
        if (evento.target === modal) {
            cerrarModal();
        }
    });

    document.addEventListener("keydown", (evento) => {
        if (
            evento.key === "Escape" &&
            modal.classList.contains("activo")
        ) {
            cerrarModal();
        }
    });

    botonGeneral.addEventListener("click", () => {
        generarContexto(false);
    });

    botonCompleto.addEventListener("click", () => {
        generarContexto(true);
    });

    botonCopiar.addEventListener("click", async () => {
        if (!campoContenido.value.trim()) {
            return;
        }

        try {
            await navigator.clipboard.writeText(campoContenido.value);
            estado.textContent = "Contexto copiado al portapapeles.";
        } catch (error) {
            estado.textContent =
                "No se pudo copiar automaticamente. Selecciona y copia el contenido manualmente.";
        }
    });
}