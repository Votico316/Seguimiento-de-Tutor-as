import { z } from "zod";
import { fecha, textoObligatorio, textoOpcional, uuid, uuidOperacion } from "@/shared/datos/esquemas";

/** Captura de HU-05: cada avance es una sesión de seguimiento. */
export const seguimientoSchema = z.object({
  alumnoPeriodoId: uuid,
  operacionId: uuidOperacion,
  fecha,
  avance: textoObligatorio("Resume el avance de la sesión."),
  comentarios: textoOpcional(),
});

export type SeguimientoEntrada = z.infer<typeof seguimientoSchema>;

export type SeguimientoDetalle = {
  id: string;
  alumnoPeriodoId: string;
  tutorId: string;
  fecha: string;
  avance: string;
  comentarios: string | null;
  creadoEn: string;
};

export type FiltrosSeguimiento = { desde?: string; hasta?: string; q?: string; cursor?: string | null };
