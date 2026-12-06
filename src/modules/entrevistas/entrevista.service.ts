import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { obtenerAlumnoPeriodo, obtenerInscripcionVigente } from "@/modules/alumnos/alumno.service";
import { esUuid } from "@/modules/alumnos/alumno.repository";
import { nombreCarrera } from "@/modules/alumnos/alumno.types";
import { erroresPorCampo } from "@/shared/datos/esquemas";
import { fechaDocumento, renderizar, type Formato } from "@/shared/documentos/generador";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { preguntasDe } from "./cuestionario";
import { insertarEntrevista, listarEntrevistas as listar, obtenerEntrevista } from "./entrevista.repository";
import { entrevistaSchema, VERSION_CUESTIONARIO, type EntrevistaDetalle } from "./entrevista.schema";

/** ServicioEntrevistas.registrarEntrevista (HU-03). */
export async function registrarEntrevista(tutor: TutorActual, entrada: unknown): Promise<EntrevistaDetalle> {
  const r = entrevistaSchema.safeParse(entrada);
  if (!r.success) throw new ErrorAplicacion("VALIDACION", undefined, erroresPorCampo(r.error));
  const d = r.data;
  await obtenerInscripcionVigente(tutor, d.alumnoPeriodoId);
  const respuestas = Object.fromEntries(Object.entries(d.respuestas).filter(([, v]) => v));
  return insertarEntrevista(tutor.supabase, tutor.id, {
    alumno_periodo_id: d.alumnoPeriodoId,
    operacion_id: d.operacionId,
    fecha: d.fecha,
    version_cuestionario: VERSION_CUESTIONARIO,
    respuestas,
    observaciones: d.observaciones || null,
    diagnostico: d.diagnostico || null,
  });
}

export async function listarEntrevistas(tutor: TutorActual, alumnoPeriodoIds: string[], cursor?: string | null) {
  return listar(tutor.supabase, alumnoPeriodoIds, { cursor });
}

/** Entrevista llenada en el formato oficial (DOCX o PDF). */
export async function generarDocumentoEntrevista(tutor: TutorActual, id: string, formato: Formato) {
  const e = esUuid(id) ? await obtenerEntrevista(tutor.supabase, id) : null;
  if (!e) throw new ErrorAplicacion("NO_ENCONTRADO");
  const a = await obtenerAlumnoPeriodo(tutor, e.alumnoPeriodoId);
  const respuestas = Object.fromEntries(preguntasDe(e.versionCuestionario).map((p) => [p.id, e.respuestas[p.id] ?? ""]));
  return renderizar({
    plantilla: "AWGST_Entrevista_Individual_HU03.docx",
    formato,
    nombre: `Entrevista_${a.matricula}_${e.fecha}`,
    valores: {
      nombreAlumno: a.nombreCompleto,
      matricula: a.matricula,
      carrera: nombreCarrera(a.carrera),
      grupo: a.grupo,
      tutor: e.tutorId === tutor.id ? tutor.nombre : "",
      fecha: fechaDocumento(e.fecha),
      ...respuestas,
      observaciones: e.observaciones ?? "",
      diagnostico: e.diagnostico ?? "",
    },
  });
}
