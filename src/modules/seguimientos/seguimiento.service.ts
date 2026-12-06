import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { obtenerInscripcionVigente } from "@/modules/alumnos/alumno.service";
import { erroresPorCampo } from "@/shared/datos/esquemas";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { esFechaValida } from "@/shared/fechas/fechas";
import { insertarSeguimiento, listarSeguimientos as listar } from "./seguimiento.repository";
import { seguimientoSchema, type FiltrosSeguimiento, type SeguimientoDetalle } from "./seguimiento.schema";

/** ServicioSeguimientos.registrarSeguimiento (HU-05). */
export async function registrarSeguimiento(tutor: TutorActual, entrada: unknown): Promise<SeguimientoDetalle> {
  const r = seguimientoSchema.safeParse(entrada);
  if (!r.success) throw new ErrorAplicacion("VALIDACION", undefined, erroresPorCampo(r.error));
  const d = r.data;
  await obtenerInscripcionVigente(tutor, d.alumnoPeriodoId);
  return insertarSeguimiento(tutor.supabase, tutor.id, {
    alumno_periodo_id: d.alumnoPeriodoId,
    operacion_id: d.operacionId,
    fecha: d.fecha,
    avance: d.avance,
    comentarios: d.comentarios || null,
  });
}

/** ServicioSeguimientos.listarSeguimientos: filtros dentro del alumno elegido. */
export async function listarSeguimientos(tutor: TutorActual, alumnoPeriodoIds: string[], filtros: FiltrosSeguimiento, limite?: number) {
  const desde = filtros.desde && esFechaValida(filtros.desde) ? filtros.desde : undefined;
  const hasta = filtros.hasta && esFechaValida(filtros.hasta) ? filtros.hasta : undefined;
  return listar(tutor.supabase, alumnoPeriodoIds, { ...filtros, desde, hasta }, limite);
}
