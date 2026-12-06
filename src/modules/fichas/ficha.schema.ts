import { z } from "zod";
import { textoOpcional } from "@/shared/datos/esquemas";
import { esFechaValida } from "@/shared/fechas/fechas";
import { REGEX_CORREO, REGEX_CURP } from "./ficha.cotejo";

/**
 * Esquema común de la ficha (HU-02): lo usan la captura manual y la
 * importación, en el navegador y otra vez en el servidor.
 * Obligatorios según la plantilla oficial: nombre completo y datos académicos.
 */
const camposFicha = z.object({
  nombreCompleto: z.string().trim().min(1, "Escribe el nombre completo.").max(200, "Máximo 200 caracteres."),
  correo: z
    .string()
    .trim()
    .max(254, "Máximo 254 caracteres.")
    .refine((v) => v === "" || REGEX_CORREO.test(v), "Escribe un correo válido."),
  telefono: z
    .string()
    .trim()
    .max(30, "Máximo 30 caracteres.")
    .refine((v) => v === "" || (/^[0-9+()\-.\s]+$/.test(v) && v.replace(/\D/g, "").length >= 7), "Escribe un teléfono válido."),
  curp: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
    .refine((v) => v === "" || REGEX_CURP.test(v), "La CURP debe tener 18 caracteres con el formato oficial."),
  domicilio: textoOpcional(500),
  fechaNacimiento: z
    .string()
    .refine((v) => v === "" || (esFechaValida(v) && v >= "1900-01-01"), "Escribe una fecha de nacimiento válida."),
  promedioAnterior: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d{1,3}([.,]\d{1,2})?$/.test(v) && Number(v.replace(",", ".")) <= 100),
      "Escribe un promedio entre 0 y 100, con hasta dos decimales.",
    ),
  matricula: z.string().trim().max(30, "Máximo 30 caracteres."),
  grupoPeriodoId: z.guid("Selecciona un grupo válido."),
});

/** Edición de la ficha de un alumno inscrito (guardar_ficha). */
export const fichaSchema = camposFicha
  .extend({
    alumnoPeriodoId: z.guid("Selecciona un alumno válido."),
    versionAlumno: z.number().int(),
    versionFicha: z.number().int().nullable(),
    objectKey: z.string().nullable(),
    nombreOriginal: z.string().max(255).nullable(),
    modificarAcademicos: z.boolean(),
  })
  .superRefine((f, ctx) => {
    if (f.modificarAcademicos && f.matricula === "") {
      ctx.addIssue({ code: "custom", path: ["matricula"], message: "Escribe la matrícula." });
    }
  });

/** Alta de un alumno nuevo desde la ficha (registrar_alumno_ficha, propuesta 08). */
export const altaSchema = camposFicha.extend({
  matricula: z.string().trim().min(1, "Escribe la matrícula.").max(30, "Máximo 30 caracteres."),
});

export type FichaEntrada = z.input<typeof fichaSchema>;
export type AltaEntrada = z.input<typeof altaSchema>;

/** Valores del documento listos para el formulario y lo leído de los datos académicos. */
export type BorradorFicha = {
  nombreOriginal: string;
  tipo: "pdf" | "docx";
  sinTexto: boolean;
  valores: Partial<Pick<FichaEntrada, "nombreCompleto" | "correo" | "telefono" | "curp" | "domicilio" | "fechaNacimiento" | "promedioAnterior">>;
  academicos: { matricula?: string; carrera?: string; grupo?: string; semestre?: string; periodoAcademico?: string };
  documento: { tutor?: string; fechaCaptura?: string };
  /** Alta: grupo del tutor que coincide con grupo, semestre y periodo del documento. */
  grupoSugeridoId: string | null;
  /** Campos leídos con dudas o ausentes (para revisión). */
  incidencias: { campo: string; tipo: "dudoso" | "ausente"; mensaje: string }[];
};
