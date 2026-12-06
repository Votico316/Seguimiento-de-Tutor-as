import { z } from "zod";
import { fecha, hora, textoObligatorio, uuid, uuidOperacion } from "@/shared/datos/esquemas";

export const MOTIVOS_ATENCION = [
  { valor: "academico", etiqueta: "Académico" },
  { valor: "psicologico", etiqueta: "Psicológico" },
  { valor: "familiar", etiqueta: "Familiar" },
  { valor: "economico", etiqueta: "Económico" },
] as const;

export type MotivoAtencion = (typeof MOTIVOS_ATENCION)[number]["valor"];

export function etiquetaMotivo(valor: string) {
  return MOTIVOS_ATENCION.find((m) => m.valor === valor)?.etiqueta ?? valor;
}

/** Captura de HU-04. El tutor se toma de la sesión, nunca del formulario. */
export const atencionSchema = z.object({
  alumnoPeriodoId: uuid,
  operacionId: uuidOperacion,
  fecha,
  hora,
  motivo: z.enum(["academico", "psicologico", "familiar", "economico"], { message: "Selecciona el motivo." }),
  notasAcuerdos: textoObligatorio("Escribe las notas y los acuerdos de la sesión."),
});

export type AtencionEntrada = z.infer<typeof atencionSchema>;

export type AtencionDetalle = {
  id: string;
  alumnoPeriodoId: string;
  tutorId: string;
  ocurridaEn: string;
  motivo: MotivoAtencion;
  notasAcuerdos: string;
  creadaEn: string;
};
