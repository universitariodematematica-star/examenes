export const prompts = {
    "seleccion-unica": `# PROMPT 1 — PREGUNTAS DE SELECCIÓN ÚNICA

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente la información de las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de selección única.

REQUISITOS:
1. Cada pregunta tendrá exactamente cuatro opciones: A, B, C y D, con una sola respuesta correcta.
2. Los tres distractores deben ser plausibles, pero claramente incorrectos según las fuentes.
3. Evita ambigüedades, respuestas parcialmente correctas, opciones equivalentes y preguntas repetidas.
4. Procura evaluar conocimientos, comprensión y aplicación, distribuyendo las preguntas entre los contenidos disponibles.
5. No inventes información ni utilices conocimientos externos.
6. Incluye una explicación de por qué la respuesta correcta es válida y una explicación individual para cada uno de los tres distractores.
7. No generes explicación individual para la opción correcta. Su explicación ya estará en [EXPLICACION_CORRECTA].
8. Utiliza lenguaje académico claro y preciso. No incluyas pistas.
9. Si las fuentes no permiten elaborar la cantidad solicitada de preguntas válidas, indícalo sin inventar información.

FORMATO OBLIGATORIO:

[TIPO: SELECCION_UNICA]

[PREGUNTA]
Enunciado completo.

[OPCION_A]
Texto de la opción A.

[OPCION_B]
Texto de la opción B.

[OPCION_C]
Texto de la opción C.

[OPCION_D]
Texto de la opción D.

[RESPUESTA_CORRECTA]
Únicamente la letra: A, B, C o D.

[EXPLICACION_CORRECTA]
Explicación de por qué la respuesta correcta es válida, según las fuentes.

[EXPLICACION_A]
Explicación de por qué A es incorrecta, únicamente si A no es la respuesta correcta.

[EXPLICACION_B]
Explicación de por qué B es incorrecta, únicamente si B no es la respuesta correcta.

[EXPLICACION_C]
Explicación de por qué C es incorrecta, únicamente si C no es la respuesta correcta.

[EXPLICACION_D]
Explicación de por qué D es incorrecta, únicamente si D no es la respuesta correcta.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para las preguntas solicitadas.
- Conserva todas las etiquetas, sin modificarlas ni omitirlas.
- Para la opción correcta, no generes explicación individual: deja su etiqueta correspondiente vacía.
- Las otras tres etiquetas deben contener explicaciones específicas de por qué sus opciones son incorrectas.
- Cada pregunta comienza con [TIPO: SELECCION_UNICA] y termina con [FIN_PREGUNTA].
- No agregues numeraciones, títulos, tablas ni comentarios fuera de los bloques.
- Utiliza texto plano.
- Puedes incluir referencias a las fuentes, siempre que no alteren las etiquetas ni la estructura.

VALIDACIÓN: Comprueba que existan exactamente la cantidad solicitada de preguntas, cuatro opciones por pregunta, una sola respuesta correcta, una explicación general de la respuesta correcta, tres explicaciones de distractores y una etiqueta vacía para la opción correcta. Verifica también que no haya información inventada ni preguntas repetidas.

Entrega exclusivamente los bloques.`,
    "seleccion-simple-inversa": `# PROMPT 8 — PREGUNTAS DE SELECCIÓN SIMPLE INVERSA

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente la información de las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de selección simple inversa.

REQUISITOS:
1. El enunciado debe presentar una definición, descripción o caracterización precisa de un concepto, término, elemento, estructura o proceso.
2. La definición constituye el enunciado de la pregunta. El estudiante debe identificar qué concepto corresponde a ella.
3. No menciones el concepto que se debe identificar dentro de la definición ni incluyas pistas que revelen la respuesta.
4. Cada pregunta tendrá exactamente cuatro opciones: A, B, C y D.
5. Cada opción contendrá un concepto o término diferente.
6. Debe existir una sola respuesta correcta: el concepto que corresponde inequívocamente a la definición presentada.
7. Los tres distractores deben ser conceptos plausibles, preferiblemente relacionados con la misma área temática, pero incorrectos para esa definición.
8. Evita conceptos equivalentes, parcialmente correctos, ambiguos o que puedan corresponder razonablemente a la definición.
9. No repitas definiciones ni conceptos evaluados.
10. No inventes información ni utilices conocimientos externos a las fuentes.
11. Incluye una explicación fundamentada de por qué el concepto correcto corresponde a la definición y una explicación individual de por qué cada distractor no corresponde.
12. Utiliza lenguaje académico claro, preciso y apropiado al nivel del contenido.

FORMATO OBLIGATORIO:

[TIPO: SELECCION_SIMPLE_INVERSA]

[PREGUNTA]
Definición completa que el estudiante deberá identificar.

[OPCION_A]
Concepto correspondiente a la opción A.

[OPCION_B]
Concepto correspondiente a la opción B.

[OPCION_C]
Concepto correspondiente a la opción C.

[OPCION_D]
Concepto correspondiente a la opción D.

[RESPUESTA_CORRECTA]
Únicamente la letra: A, B, C o D.

[EXPLICACION_CORRECTA]
Explicación fundamentada de por qué el concepto elegido corresponde a la definición presentada.

[EXPLICACION_A]
Explicación de por qué el concepto A no corresponde a la definición, únicamente si A no es la respuesta correcta.

[EXPLICACION_B]
Explicación de por qué el concepto B no corresponde a la definición, únicamente si B no es la respuesta correcta.

[EXPLICACION_C]
Explicación de por qué el concepto C no corresponde a la definición, únicamente si C no es la respuesta correcta.

[EXPLICACION_D]
Explicación de por qué el concepto D no corresponde a la definición, únicamente si D no es la respuesta correcta.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para las preguntas solicitadas.
- Conserva todas las etiquetas, sin modificarlas ni omitirlas.
- La definición debe ser el enunciado y los conceptos deben ser las opciones.
- La respuesta correcta debe identificar el concepto que corresponde a la definición.
- Deja vacía la explicación individual de la opción correcta.
- Las explicaciones de los tres distractores deben indicar por qué sus conceptos no corresponden a la definición.
- Cada pregunta comienza con [TIPO: SELECCION_SIMPLE_INVERSA] y termina con [FIN_PREGUNTA].
- No agregues numeraciones, títulos, tablas ni comentarios fuera de los bloques.
- Utiliza texto plano.

VALIDACIÓN:
Comprueba que existan exactamente __CANTIDAD__ preguntas, cada una con una definición precisa, cuatro conceptos diferentes, una única respuesta correcta y cuatro etiquetas de explicación. Verifica que los distractores sean incorrectos, que la definición no revele el concepto y que las explicaciones correspondan a las fuentes.

Entrega exclusivamente los bloques.`,
    "seleccion-multiple": `# PROMPT 2 — PREGUNTAS DE SELECCIÓN MÚLTIPLE

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente la información de las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de selección múltiple.

REQUISITOS:
1. Cada pregunta tendrá exactamente seis opciones: A, B, C, D, E y F.
2. Cada pregunta tendrá exactamente dos opciones correctas y cuatro distractores incorrectos.
3. Las dos respuestas correctas deben ser inequívocamente válidas según las fuentes.
4. Los cuatro distractores deben ser plausibles, pero claramente incorrectos según las fuentes.
5. Evita ambigüedades, respuestas parcialmente correctas, opciones equivalentes y preguntas repetidas.
6. Procura evaluar conocimientos, comprensión y aplicación, distribuyendo las preguntas entre los contenidos disponibles.
7. No inventes información ni utilices conocimientos externos.
8. Incluye una explicación conjunta de por qué las dos respuestas correctas son válidas y una explicación individual para cada uno de los cuatro distractores.
9. No generes explicaciones individuales para las opciones correctas. Su justificación ya estará en [EXPLICACION_CORRECTA].
10. Utiliza lenguaje académico claro y preciso. No incluyas pistas.
11. Si las fuentes no permiten elaborar la cantidad solicitada de preguntas válidas, indícalo sin inventar información.

FORMATO OBLIGATORIO:

[TIPO: SELECCION_MULTIPLE]

[PREGUNTA]
Enunciado completo.

[OPCION_A]
Texto de la opción A.

[OPCION_B]
Texto de la opción B.

[OPCION_C]
Texto de la opción C.

[OPCION_D]
Texto de la opción D.

[OPCION_E]
Texto de la opción E.

[OPCION_F]
Texto de la opción F.

[RESPUESTAS_CORRECTAS]
Únicamente las dos letras correspondientes, separadas por coma. Ejemplo: B, E.

[EXPLICACION_CORRECTA]
Explicación de por qué ambas respuestas son correctas, según las fuentes.

[EXPLICACION_A]
Explicación de por qué A es incorrecta, únicamente si A no es una respuesta correcta.

[EXPLICACION_B]
Explicación de por qué B es incorrecta, únicamente si B no es una respuesta correcta.

[EXPLICACION_C]
Explicación de por qué C es incorrecta, únicamente si C no es una respuesta correcta.

[EXPLICACION_D]
Explicación de por qué D es incorrecta, únicamente si D no es una respuesta correcta.

[EXPLICACION_E]
Explicación de por qué E es incorrecta, únicamente si E no es una respuesta correcta.

[EXPLICACION_F]
Explicación de por qué F es incorrecta, únicamente si F no es una respuesta correcta.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para las preguntas solicitadas.
- Conserva todas las etiquetas, sin modificarlas ni omitirlas.
- Cada pregunta debe tener seis opciones y exactamente dos respuestas correctas.
- Para cada opción correcta, deja vacía su etiqueta de explicación individual.
- Las otras cuatro etiquetas deben contener explicaciones específicas de por qué sus opciones son incorrectas.
- Cada pregunta comienza con [TIPO: SELECCION_MULTIPLE] y termina con [FIN_PREGUNTA].
- No agregues numeraciones, títulos, tablas ni comentarios fuera de los bloques.
- Utiliza texto plano.
- Puedes incluir referencias a las fuentes, siempre que no alteren las etiquetas ni la estructura.

VALIDACIÓN:
Comprueba que existan exactamente la cantidad solicitada de preguntas, seis opciones por pregunta, exactamente dos respuestas correctas diferentes entre sí, una explicación conjunta de ambas respuestas y cuatro explicaciones de distractores. Verifica que las dos etiquetas de explicación correspondientes a las opciones correctas estén vacías. Comprueba también que no haya información inventada ni preguntas repetidas.

Entrega exclusivamente los bloques.`,
    "verdadero-falso": `# PROMPT 3 — PREGUNTAS DE VERDADERO O FALSO

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de verdadero o falso.

REQUISITOS:
1. Cada pregunta debe presentar una afirmación clara, concreta y con una única respuesta correcta.
2. Distribuye equilibradamente las respuestas entre VERDADERO y FALSO.
3. Evalúa conocimientos y comprensión, evitando preguntas repetidas o ambiguas.
4. No inventes información ni utilices conocimientos externos.
5. No incluyas pistas ni reveles la respuesta en el enunciado.

EXPLICACIONES:
- Si la respuesta es VERDADERO, [EXPLICACION_VERDADERO] debe fundamentar por qué la afirmación es correcta. [EXPLICACION_FALSO] debe señalar qué información de las fuentes contradice una negación de esa afirmación.
- Si la respuesta es FALSO, [EXPLICACION_FALSO] debe identificar el error y presentar la información correcta. [EXPLICACION_VERDADERO] debe explicar qué establece realmente la información de las fuentes.
- Ambas explicaciones deben ser concretas, educativas y coherentes con las fuentes.
- No utilices situaciones hipotéticas, expresiones como "sería falsa si..." ni explicaciones que simplemente repitan el enunciado.

FORMATO OBLIGATORIO:

[TIPO: VERDADERO_FALSO]

[PREGUNTA]
Afirmación que debe evaluar el estudiante.

[RESPUESTA_CORRECTA]
VERDADERO o FALSO.

[EXPLICACION_VERDADERO]
Explicación fundamentada en las fuentes.

[EXPLICACION_FALSO]
Explicación fundamentada en las fuentes.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para las preguntas solicitadas.
- Conserva todas las etiquetas e incluye ambas explicaciones.
- No agregues numeraciones, títulos ni comentarios fuera de los bloques.
- Utiliza texto plano.
- Si las fuentes no permiten elaborar la cantidad solicitada, indícalo sin inventar información.

VALIDACIÓN:
Comprueba que existan exactamente la cantidad solicitada de preguntas, una única respuesta correcta por pregunta, distribución equilibrada y explicaciones que fundamenten correctamente ambas interpretaciones, sin hipótesis ni contradicciones.

Entrega exclusivamente los bloques.`,
    "respuesta-corta": `# PROMPT 4 — PREGUNTAS DE RESPUESTA CORTA

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de respuesta corta.

REQUISITOS:
1. Cada pregunta debe solicitar una respuesta breve, concreta y específica.
2. Evalúa conocimientos y comprensión, no simples opiniones.
3. Cada pregunta debe tener una respuesta esperada fundamentada en las fuentes.
4. Incluye términos equivalentes o formulaciones alternativas que también puedan considerarse correctas, cuando corresponda.
5. Evita preguntas ambiguas, repetidas o que admitan múltiples interpretaciones.
6. No inventes información ni utilices conocimientos externos.
7. No incluyas pistas ni respuestas en los enunciados.

FORMATO OBLIGATORIO:

[TIPO: RESPUESTA_CORTA]

[PREGUNTA]
Enunciado de la pregunta.

[RESPUESTA_ESPERADA]
Respuesta concreta fundamentada en las fuentes.

[RESPUESTAS_EQUIVALENTES]
Otras respuestas o formulaciones que también pueden considerarse correctas. Si no existen, dejar vacío.

[CRITERIO_EVALUACION]
Indica qué elementos esenciales debe contener la respuesta para considerarse correcta.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para las preguntas solicitadas.
- Conserva todas las etiquetas.
- Utiliza respuestas breves y criterios claros.
- No agregues numeraciones, títulos ni comentarios fuera de los bloques.
- Utiliza texto plano.
- Si las fuentes no permiten elaborar la cantidad solicitada, indícalo sin inventar información.

VALIDACIÓN:
Comprueba que existan exactamente la cantidad solicitada de preguntas, que cada una tenga una respuesta esperada verificable y que los criterios permitan determinar objetivamente si la respuesta del estudiante es correcta.

Entrega exclusivamente los bloques.`,
    "desarrollo": `# PROMPT 5 — PREGUNTAS DE DESARROLLO

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de desarrollo.

REQUISITOS:
1. Cada pregunta debe exigir una respuesta elaborada, con explicación y desarrollo de ideas.
2. Evalúa comprensión profunda, análisis, argumentación, relación entre conceptos o aplicación de conocimientos.
3. Cada pregunta debe estar fundamentada en la información de las fuentes.
4. Evita preguntas que puedan responderse con una palabra, una frase breve o una simple enumeración.
5. Formula enunciados claros, específicos y sin ambigüedades.
6. No repitas el mismo contenido o enfoque en varias preguntas.
7. No inventes información ni utilices conocimientos externos.
8. No incluyas pistas ni respuestas en los enunciados.

CRITERIOS DE EVALUACIÓN:
- Define los aspectos esenciales que debería abordar una respuesta satisfactoria.
- Indica qué conocimientos, explicaciones o relaciones conceptuales deben estar presentes.
- Los criterios deben permitir al docente valorar la calidad de la respuesta.
- No redactes una respuesta modelo ni resuelvas la pregunta.

FORMATO OBLIGATORIO:

[TIPO: DESARROLLO]

[PREGUNTA]
Enunciado de la pregunta de desarrollo.

[CRITERIOS_EVALUACION]
Aspectos que el docente debe considerar al evaluar la respuesta.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para cada pregunta.
- Conserva todas las etiquetas.
- Utiliza texto plano.
- No agregues numeraciones, títulos ni comentarios fuera de los bloques.
- Si las fuentes no permiten elaborar la cantidad solicitada, indícalo sin inventar información.

VALIDACIÓN:
Comprueba que las preguntas exijan respuestas desarrolladas, que sean diferentes entre sí y que los criterios permitan evaluar objetivamente los conocimientos y el razonamiento del estudiante.

Entrega exclusivamente los bloques.`,
    "completacion-opciones": `# PROMPT 6 — PREGUNTAS DE COMPLETACIÓN CON OPCIONES

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de completación con opciones.

REQUISITOS:
1. Cada pregunta debe presentar un enunciado o texto breve con un único espacio en blanco que el estudiante deberá completar.
2. El espacio en blanco debe estar representado mediante: __________.
3. Cada pregunta debe incluir exactamente cuatro opciones identificadas como A, B, C y D.
4. Debe existir una sola opción correcta.
5. Las otras tres opciones deben ser distractores plausibles, relacionados con el contenido, pero incorrectos según las fuentes.
6. Las cuatro opciones deben tener una estructura gramatical compatible con el enunciado.
7. Evalúa conocimientos y comprensión, evitando preguntas ambiguas o demasiado evidentes.
8. No repitas conceptos ni preguntas.
9. No inventes información ni utilices conocimientos externos.
10. No incluyas pistas que permitan identificar fácilmente la respuesta correcta.

FORMATO OBLIGATORIO:

[TIPO: COMPLETACION_OPCIONES]

[ENUNCIADO]
Texto que contiene un único espacio en blanco: __________.

[OPCIONES]
A) Primera opción.
B) Segunda opción.
C) Tercera opción.
D) Cuarta opción.

[RESPUESTA_CORRECTA]
Letra de la opción correcta.

[EXPLICACION]
Explicación breve y fundamentada en las fuentes de por qué esa opción completa correctamente el enunciado.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para cada pregunta.
- Conserva todas las etiquetas.
- Incluye exactamente cuatro opciones por pregunta.
- La respuesta correcta debe corresponder exactamente a una de las opciones presentadas.
- No agregues numeraciones, títulos ni comentarios fuera de los bloques.
- Utiliza texto plano.
- Si las fuentes no permiten elaborar la cantidad solicitada, indícalo sin inventar información.

VALIDACIÓN:
Comprueba que existan exactamente __CANTIDAD__ preguntas, que cada una tenga un único espacio en blanco, cuatro opciones, una sola respuesta correcta y una explicación coherente con las fuentes.

Entrega exclusivamente los bloques.`,

    "completacion-escritura": `# PROMPT 7 — PREGUNTAS DE COMPLETACIÓN MEDIANTE ESCRITURA

Actúa como especialista en diseño de evaluaciones académicas. Utiliza exclusivamente las fuentes de este NotebookLM.

Genera exactamente __CANTIDAD__ preguntas diferentes de completación mediante escritura.

REQUISITOS:
1. Cada pregunta debe presentar un enunciado, oración o texto breve al que le falten una o varias palabras o expresiones.
2. Representa cada espacio que debe completar el estudiante mediante: __________.
3. Cada pregunta puede contener uno o varios espacios en blanco, según el contenido que se desea evaluar.
4. Los espacios deben requerir respuestas concretas y fundamentadas en las fuentes.
5. Evita que el contexto permita adivinar las respuestas sin conocer el contenido.
6. No utilices opciones de respuesta ni pistas.
7. Evita preguntas ambiguas en las que puedan encajar múltiples respuestas sin criterios claros.
8. No repitas conceptos ni preguntas.
9. No inventes información ni utilices conocimientos externos.

RESPUESTAS Y CRITERIOS:
- Proporciona la respuesta esperada para cada espacio, respetando el orden en que aparece.
- Incluye respuestas equivalentes que también puedan considerarse correctas, cuando existan.
- Establece criterios que permitan al docente valorar si la respuesta escrita expresa correctamente el concepto solicitado.
- No redactes explicaciones extensas ni respuestas modelo.

FORMATO OBLIGATORIO:

[TIPO: COMPLETACION_ESCRITURA]

[ENUNCIADO]
Texto con uno o varios espacios en blanco: __________.

[RESPUESTAS_ESPERADAS]
1. Respuesta correspondiente al primer espacio.
2. Respuesta correspondiente al segundo espacio, si existe.

[RESPUESTAS_EQUIVALENTES]
1. Formulaciones alternativas aceptables para el primer espacio.
2. Formulaciones alternativas aceptables para el segundo espacio, si existe.

[CRITERIOS_EVALUACION]
Aspectos que el docente debe considerar para evaluar las respuestas escritas.

[FIN_PREGUNTA]

REGLAS DE SALIDA:
- Repite exactamente esta estructura para cada pregunta.
- Conserva todas las etiquetas.
- Mantén el orden de las respuestas de acuerdo con los espacios del enunciado.
- Si una pregunta tiene un solo espacio, incluye una sola respuesta esperada.
- Si no existen respuestas equivalentes, indícalo expresamente.
- No agregues numeraciones, títulos ni comentarios fuera de los bloques.
- Utiliza texto plano.
- Si las fuentes no permiten elaborar la cantidad solicitada, indícalo sin inventar información.

VALIDACIÓN:
Comprueba que existan exactamente __CANTIDAD__ preguntas, que cada espacio tenga una respuesta esperada correspondiente, que las respuestas sean verificables en las fuentes y que los criterios permitan evaluar objetivamente lo escrito por el estudiante.

Entrega exclusivamente los bloques.`,};
