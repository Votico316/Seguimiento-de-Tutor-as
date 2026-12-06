import { z } from "zod";
import { fecha, textoObligatorio, textoOpcional, uuid, uuidOperacion } from "@/shared/datos/esquemas";

/** Captura de HU-06. El estado lo controla el servidor (inicial: registrada). */
export const canalizacionSchema = z.object({
  alumnoPeriodoId: uuid,
  operacionId: uuidOperacion,
  servicioCodigo: z.string().trim().min(1, "Selecciona un servicio.").max(60),
  fecha,
  motivo: textoObligatorio("Describe brevemente por qué se solicita el servicio."),
  observaciones: textoOpcional(),
});

export type CanalizacionEntrada = z.infer<typeof canalizacionSchema>;

export type ServicioCanalizacion = { codigo: string; nombre: string };

export const ESTADOS_CANALIZACION: Record<string, string> = { registrada: "Registrada" };
export const etiquetaEstado = (e: string) => ESTADOS_CANALIZACION[e] ?? e;

export type CanalizacionDetalle = {
  id: string;
  alumnoPeriodoId: string;
  tutorId: string;
  servicioCodigo: string;
  servicioNombre: string;
  fecha: string;
  motivo: string;
  observaciones: string | null;
  estado: string;
  creadaEn: string;
};
