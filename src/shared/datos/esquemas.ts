import { z } from "zod";
import { esFechaValida, esHoraValida } from "@/shared/fechas/fechas";

// z.guid(): acepta cualquier UUID con formato válido (los de prueba no son RFC 4122).
export const uuid = z.guid("Selecciona un alumno válido.");
export const uuidOperacion = z.guid();
export const fecha = z.string().refine(esFechaValida, "Escribe una fecha válida.");
export const hora = z.string().refine(esHoraValida, "Escribe una hora válida (HH:MM).");
export const textoObligatorio = (mensaje: string, max = 5000) =>
  z.string().trim().min(1, mensaje).max(max, `Máximo ${max} caracteres.`);
export const textoOpcional = (max = 5000) => z.string().trim().max(max, `Máximo ${max} caracteres.`);

/** Convierte los errores de Zod en mensajes por campo. */
export function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = issue.path.join(".");
    campos[k] ??= issue.message;
  }
  return campos;
}
