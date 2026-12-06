import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { obtenerInscripcionVigente } from "@/modules/alumnos/alumno.service";
import { erroresPorCampo } from "@/shared/datos/esquemas";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { combinarFechaHora } from "@/shared/fechas/fechas";
import { insertarAtencion, listarAtenciones as listar } from "./atencion.repository";
import { atencionSchema, type AtencionDetalle } from "./atencion.schema";

/** ServicioAtenciones.registrarAtencion (HU-04). */
export async function registrarAtencion(tutor: TutorActual, entrada: unknown): Promise<AtencionDetalle> {
  const r = atencionSchema.safeParse(entrada);
  if (!r.success) throw new ErrorAplicacion("VALIDACION", undefined, erroresPorCampo(r.error));
  const datos = r.data;
  await obtenerInscripcionVigente(tutor, datos.alumnoPeriodoId);
  return insertarAtencion(tutor.supabase, tutor.id, {
    alumno_periodo_id: datos.alumnoPeriodoId,
    operacion_id: datos.operacionId,
    ocurrida_en: combinarFechaHora(datos.fecha, datos.hora),
    motivo: datos.motivo,
    notas_acuerdos: datos.notasAcuerdos,
  });
}

export async function listarAtenciones(tutor: TutorActual, alumnoPeriodoIds: string[], cursor?: string | null) {
  return listar(tutor.supabase, alumnoPeriodoIds, { cursor });
}
