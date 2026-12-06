import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { obtenerAlumnoPeriodo, obtenerInscripcionVigente } from "@/modules/alumnos/alumno.service";
import { esUuid } from "@/modules/alumnos/alumno.repository";
import { nombreCarrera } from "@/modules/alumnos/alumno.types";
import { erroresPorCampo } from "@/shared/datos/esquemas";
import { fechaDocumento, renderizar, type Formato } from "@/shared/documentos/generador";
import { ErrorAplicacion } from "@/shared/errores/errores";
import {
  insertarCanalizacion,
  listarCanalizaciones as listar,
  listarServicios,
  obtenerCanalizacion,
} from "./canalizacion.repository";
import { canalizacionSchema, etiquetaEstado, type CanalizacionDetalle } from "./canalizacion.schema";

export { listarServicios };

/** ServicioCanalizaciones.registrarCanalizacion (HU-06). */
export async function registrarCanalizacion(tutor: TutorActual, entrada: unknown): Promise<CanalizacionDetalle> {
  const r = canalizacionSchema.safeParse(entrada);
  if (!r.success) throw new ErrorAplicacion("VALIDACION", undefined, erroresPorCampo(r.error));
  const d = r.data;
  await obtenerInscripcionVigente(tutor, d.alumnoPeriodoId);
  const servicios = await listarServicios(tutor.supabase);
  if (!servicios.some((s) => s.codigo === d.servicioCodigo)) {
    throw new ErrorAplicacion("VALIDACION", undefined, { servicioCodigo: "Selecciona un servicio del catálogo." });
  }
  return insertarCanalizacion(tutor.supabase, tutor.id, {
    alumno_periodo_id: d.alumnoPeriodoId,
    operacion_id: d.operacionId,
    servicio_codigo: d.servicioCodigo,
    fecha: d.fecha,
    motivo: d.motivo,
    observaciones: d.observaciones || null,
  });
}

export async function listarCanalizaciones(tutor: TutorActual, alumnoPeriodoIds: string[], cursor?: string | null) {
  return listar(tutor.supabase, alumnoPeriodoIds, { cursor });
}

/**
 * ServicioCanalizaciones.generarDocumento: llena el formato oficial con la
 * fila autorizada. La descarga no modifica el registro.
 */
export async function generarDocumento(tutor: TutorActual, id: string, formato: Formato) {
  const c = esUuid(id) ? await obtenerCanalizacion(tutor.supabase, id) : null;
  if (!c) throw new ErrorAplicacion("NO_ENCONTRADO");
  const a = await obtenerAlumnoPeriodo(tutor, c.alumnoPeriodoId);
  return renderizar({
    plantilla: "AWGST_Formato_Canalizacion_HU06.docx",
    formato,
    nombre: `Canalizacion_${a.matricula}_${c.fecha}`,
    valores: {
      nombreAlumno: a.nombreCompleto,
      matricula: a.matricula,
      carrera: nombreCarrera(a.carrera),
      grupo: a.grupo,
      tutor: c.tutorId === tutor.id ? tutor.nombre : "",
      fecha: fechaDocumento(c.fecha),
      servicioCodigo: c.servicioNombre,
      estado: etiquetaEstado(c.estado),
      motivo: c.motivo,
      observaciones: c.observaciones ?? "",
    },
  });
}
