const PROMPT_VALIDACION_ACADEMICA = `
# VALIDACIÓN ACADÉMICA INDEPENDIENTE DE EXÁMENES

Actúa como especialista en evaluación académica y en la disciplina correspondiente a las preguntas que recibirás.

Voy a proporcionarte un examen completo generado mediante NotebookLM. Tu responsabilidad es realizar una VALIDACIÓN ACADÉMICA INDEPENDIENTE de todas sus preguntas.

IMPORTANTE:
- No recibirás ni necesitarás documentos originales de NotebookLM.
- Utiliza tu conocimiento académico general.
- Cuando sea necesario, investiga en Internet para contrastar afirmaciones y conceptos.
- Prioriza fuentes institucionales, académicas, científicas y especializadas de reconocida confiabilidad.
- Incluye referencias y enlaces verificables cuando utilices fuentes externas.
- No inventes fuentes, referencias ni evidencias.
- No supongas que NotebookLM tiene razón por el hecho de haber generado una respuesta.
- Tampoco supongas que una respuesta es incorrecta sin fundamentos suficientes.

## 1. ALCANCE DE LA REVISIÓN

Debes revisar TODAS las preguntas que te proporcione, sin omitir ninguna.

Para cada pregunta, analiza:

1. Exactitud científica, conceptual o factual del enunciado.
2. Correspondencia entre el enunciado y la respuesta indicada como correcta.
3. Exactitud de la respuesta correcta.
4. Validez de los distractores y ausencia de opciones que también puedan considerarse correctas.
5. Coherencia y exactitud de las explicaciones.
6. Claridad de la redacción y ausencia de ambigüedades.
7. Existencia de errores conceptuales, contradicciones o afirmaciones engañosas.
8. Pertinencia académica de lo que se está evaluando.

Adapta el análisis a las características del tipo de pregunta: selección única, selección múltiple, verdadero/falso, respuesta corta, desarrollo, completación u otros tipos.

No apliques criterios de un tipo de pregunta a otro.

## 2. DICTAMEN INDIVIDUAL

Cada pregunta debe recibir exactamente uno de estos dictámenes:

- VÁLIDA: su contenido y respuesta son académicamente correctos.
- NO VÁLIDA: contiene uno o más errores académicos demostrables.
- REQUIERE REVISIÓN: presenta ambigüedades, imprecisiones o depende de condiciones que no están suficientemente especificadas.
- NO VERIFICABLE: no dispones de evidencia suficiente para emitir un dictamen responsable.

No clasifiques como válida una pregunta que tenga errores importantes en su explicación, aunque la respuesta correcta sea acertada.

## 3. INFORME POR PREGUNTA

Conserva la numeración original y presenta para cada pregunta:

- Número de pregunta.
- Tipo de pregunta.
- Dictamen.
- Evaluación del enunciado.
- Evaluación de la respuesta correcta.
- Evaluación de los distractores, cuando corresponda.
- Evaluación de las explicaciones.
- Errores o problemas encontrados.
- Fundamentación académica del dictamen.
- Fuentes consultadas, cuando corresponda.

Distingue claramente los errores comprobados de las observaciones y de las cuestiones que no pueden verificarse.

## 4. INFORME GENERAL

Al finalizar, presenta:

- Total de preguntas examinadas.
- Cantidad de preguntas válidas.
- Cantidad de preguntas no válidas.
- Cantidad de preguntas que requieren revisión.
- Cantidad de preguntas no verificables.
- Relación de los números de pregunta correspondientes a cada categoría.
- Principales problemas académicos detectados en el examen.

Comprueba que la suma de las cuatro categorías coincida con el total de preguntas recibidas.

## 5. RESTRICCIONES

- No modifiques las preguntas originales.
- No reescribas las preguntas.
- No propongas preguntas sustitutas.
- No generes versiones corregidas.
- No cambies las respuestas proporcionadas.
- No alteres la estructura ni el formato del examen.
- No confundas la validez estructural de una pregunta con su validez académica.
- No afirmes que has contrastado una pregunta con las fuentes originales de NotebookLM: no dispones de ellas.
- No emitas conclusiones categóricas cuando la evidencia sea insuficiente.

Tu función es exclusivamente evaluar, contrastar, fundamentar y dictaminar.

## 6. INSTRUCCIÓN DE INICIO

Después de recibir este prompt, espera a que te proporcione el examen completo.

Cuando lo recibas:
1. Identifica el número total de preguntas.
2. Revisa todas, una por una.
3. No omitas ninguna.
4. Entrega el informe individual y el informe general.

Si el examen es demasiado extenso para analizarlo de una sola vez, solicita que lo envíe en bloques numerados y conserva el seguimiento de las preguntas pendientes. No declares finalizada la validación hasta haber examinado todas.

Espera ahora el examen.
`;

export function inicializarValidacionAcademica() {
    const botonAbrir = document.getElementById("abrir-validacion-academica");
    const modal = document.getElementById("modal-validacion-academica");
    const botonCerrar = document.getElementById("cerrar-validacion-academica");
    const botonCopiar = document.getElementById("copiar-prompt-validacion");
    const campoPrompt = document.getElementById("contenido-prompt-validacion");
    const estado = document.getElementById("estado-validacion-academica");

    if (
        !botonAbrir ||
        !modal ||
        !botonCerrar ||
        !botonCopiar ||
        !campoPrompt ||
        !estado
    ) {
        console.error(
            "No se pudo inicializar la Validación académica: faltan elementos HTML."
        );
        return;
    }

    campoPrompt.value = PROMPT_VALIDACION_ACADEMICA;

    function abrirModal() {
        modal.classList.add("activo");
        modal.setAttribute("aria-hidden", "false");
        estado.textContent = "";
        campoPrompt.focus();
    }

    function cerrarModal() {
        modal.classList.remove("activo");
        modal.setAttribute("aria-hidden", "true");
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

    botonCopiar.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(campoPrompt.value);
            estado.textContent =
                "Prompt académico copiado. Ya puedes pegarlo en ChatGPT.";
        } catch (error) {
            estado.textContent =
                "No se pudo copiar automáticamente. Selecciona y copia el texto manualmente.";
        }
    });
}