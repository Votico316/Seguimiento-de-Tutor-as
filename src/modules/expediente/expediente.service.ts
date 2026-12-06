import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { inscripcionesDeAlumno } from "@/modules/alumnos/alumno.repository";
import type { AlumnoPeriodoResumen } from "@/modules/alumnos/alumno.types";
import { obtenerFichaPorInscripcion } from "@/modules/fichas/ficha.repository";
import type { FichaDetalle } from "@/modules/fichas/ficha.types";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { listarActividades, type FiltrosActividad } from "./consulta-actividades";

export type ExpedienteResumen = {
  alumnoId: string;
  inscripciones: AlumnoPeriodoResumen[];
  inscripcion: AlumnoPeriodoResumen;
  ficha: FichaDetalle | null;
};

/**
 * ServicioExpediente.obtenerExpediente: reúne los periodos autorizados del
 * alumno y la ficha de la inscripción elegida (por defecto la más reciente o
 * la del periodo activo).
 */
export async function obtenerExpediente(
  tutor: TutorActual,
  alumnoId: string,
  { periodoId, periodoActivoId }: { periodoId?: string; periodoActivoId?: string } = {},
): Promise<ExpedienteResumen> {
  const inscripciones = await inscripcionesDeAlumno(tutor.supabase, alumnoId);
  if (inscripciones.length === 0) throw new ErrorAplicacion("NO_ENCONTRADO");
  const inscripcion =
    inscripciones.find((i) => i.periodoId === periodoId) ??
    inscripciones.find((i) => i.periodoId === periodoActivoId) ??
    inscripciones[0];
  const ficha = await obtenerFichaPorInscripcion(tutor.supabase, inscripcion.alumnoPeriodoId, tutor.id);
  return { alumnoId, inscripciones, inscripcion, ficha };
}

/** ServicioExpediente.listarHistorial: actividades de todos los periodos autorizados. */
export async function listarHistorial(
  tutor: TutorActual,
  expediente: ExpedienteResumen,
  filtros: Omit<FiltrosActividad, "alumnoPeriodoIds"> = {},
  cursor?: string | null,
) {
  return listarActividades(
    tutor.supabase,
    { ...filtros, alumnoPeriodoIds: expediente.inscripciones.map((i) => i.alumnoPeriodoId) },
    { cursor },
  );
}
