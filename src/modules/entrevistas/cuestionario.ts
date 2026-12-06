/**
 * Cuestionario de la entrevista individual (HU-03), tomado del formato
 * oficial AWGST_Entrevista_Individual_HU03.docx. Los ID de pregunta son las
 * etiquetas de los controles de Word, así el registro y el formato coinciden.
 * Si cambian las preguntas, se crea una versión nueva y se conserva esta para
 * leer las entrevistas ya guardadas.
 */
export type Pregunta = { id: string; texto: string; ayuda: string };

export const CUESTIONARIOS: Record<string, Pregunta[]> = {
  "AWGST-HU03-v1": [
    {
      id: "respuesta_01",
      texto: "¿Cómo va tu desempeño académico este semestre?",
      ayuda: "Registra la respuesta del alumno.",
    },
    {
      id: "respuesta_02",
      texto: "¿Qué dificultades están afectando tu desempeño?",
      ayuda: "Registra las dificultades que el alumno decida compartir.",
    },
    {
      id: "respuesta_03",
      texto: "¿Qué apoyo necesitas para avanzar?",
      ayuda: "Registra el apoyo que solicita el alumno.",
    },
  ],
};

export const VERSION_ACTIVA = "AWGST-HU03-v1";
export const PREGUNTAS_ACTIVAS = CUESTIONARIOS[VERSION_ACTIVA];

export function preguntasDe(version: string): Pregunta[] {
  return CUESTIONARIOS[version] ?? [];
}
