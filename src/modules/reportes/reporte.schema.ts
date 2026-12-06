import { z } from "zod";
import { fecha } from "@/shared/datos/esquemas";
import type { TipoActividad } from "@/modules/expediente/consulta-actividades";

/** Tipos de reporte del prototipo (P. 9). Cada uno determina las actividades incluidas. */
export const TIPOS_REPORTE = {
  resumen: { etiqueta: "Resumen de actividades", tipos: ["entrevista", "atencion", "seguimiento", "canalizacion"] },
  entrevistas: { etiqueta: "Entrevistas", tipos: ["entrevista"] },
  seguimientos: { etiqueta: "Seguimientos", tipos: ["seguimiento"] },
} as const satisfies Record<string, { etiqueta: string; tipos: readonly TipoActividad[] }>;

export type TipoReporte = keyof typeof TIPOS_REPORTE;

export const GRUPO_TODOS = "todos";

const vacioAIndefinido = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/**
 * Validador único de filtros: lo usan la vista previa y la descarga, así
 * ambas parten del mismo conjunto.
 */
export const filtrosReporteSchema = z
  .object({
    tipo: z.preprocess(vacioAIndefinido, z.enum(["resumen", "entrevistas", "seguimientos"], "Selecciona un tipo de reporte.").default("resumen")),
    periodo: z.preprocess(vacioAIndefinido, z.guid("Selecciona un periodo válido.").optional()),
    grupo: z.preprocess(vacioAIndefinido, z.union([z.literal(GRUPO_TODOS), z.guid()], "Selecciona un grupo válido.").optional()),
    desde: z.preprocess(vacioAIndefinido, fecha.optional()),
    hasta: z.preprocess(vacioAIndefinido, fecha.optional()),
  })
  .refine((f) => !f.desde || !f.hasta || f.desde <= f.hasta, {
    message: "La fecha final debe ser igual o posterior a la inicial.",
    path: ["hasta"],
  });

export type EntradaFiltros = z.input<typeof filtrosReporteSchema>;
