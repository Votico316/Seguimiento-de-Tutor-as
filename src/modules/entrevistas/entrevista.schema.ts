import { z } from "zod";
import { fecha, textoOpcional, uuid, uuidOperacion } from "@/shared/datos/esquemas";
import { PREGUNTAS_ACTIVAS, VERSION_ACTIVA } from "./cuestionario";

const respuestas = z.object(
  Object.fromEntries(PREGUNTAS_ACTIVAS.map((p) => [p.id, textoOpcional()])) as Record<string, ReturnType<typeof textoOpcional>>,
);

/** Captura de HU-03 con la versión activa del cuestionario. */
export const entrevistaSchema = z
  .object({
    alumnoPeriodoId: uuid,
    operacionId: uuidOperacion,
    fecha,
    respuestas,
    observaciones: textoOpcional(),
    diagnostico: textoOpcional(),
  })
  .refine(
    (d) => Object.values(d.respuestas).some((r) => r) || d.observaciones || d.diagnostico,
    { message: "Registra al menos una respuesta, las observaciones o el diagnóstico.", path: ["observaciones"] },
  );

export type EntrevistaEntrada = z.infer<typeof entrevistaSchema>;
export const VERSION_CUESTIONARIO = VERSION_ACTIVA;

export type EntrevistaDetalle = {
  id: string;
  alumnoPeriodoId: string;
  tutorId: string;
  fecha: string;
  versionCuestionario: string;
  respuestas: Record<string, string>;
  observaciones: string | null;
  diagnostico: string | null;
  creadaEn: string;
};
