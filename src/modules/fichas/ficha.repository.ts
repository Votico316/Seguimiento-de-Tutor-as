import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { desdePostgrest } from "@/shared/errores/errores";
import { esUuid } from "@/modules/alumnos/alumno.repository";
import { etiquetaGrupo } from "@/modules/alumnos/alumno.types";
import type { FichaDetalle } from "./ficha.types";

const SELECT = `
  id, alumno_id, periodo_id, grupo_periodo_id,
  alumno ( id, matricula, nombre_completo, correo, telefono, curp, domicilio, fecha_nacimiento, version ),
  grupo:grupo_periodo!alumno_periodo_grupo_fk ( id, clave_grupo, carrera, semestre ),
  periodo:periodo_academico ( id, clave, nombre ),
  ficha:ficha_identificacion ( id, promedio_anterior, version, actualizada_en, actualizada_por,
    archivo:archivo_ficha!ficha_archivo_fk ( id, nombre_original, mime_type, tamano_bytes, creado_en ) )
`;

type Fila = {
  id: string;
  alumno_id: string;
  periodo_id: string;
  grupo_periodo_id: string;
  alumno: {
    id: string; matricula: string; nombre_completo: string; correo: string | null; telefono: string | null;
    curp: string | null; domicilio: string | null; fecha_nacimiento: string | null; version: number;
  };
  grupo: { id: string; clave_grupo: string; carrera: string; semestre: number };
  periodo: { id: string; clave: string; nombre: string };
  ficha:
    | {
        id: string; promedio_anterior: number | null; version: number; actualizada_en: string; actualizada_por: string;
        archivo: { id: string; nombre_original: string; mime_type: string; tamano_bytes: number; creado_en: string } | null;
      }
    | null
    | Array<unknown>;
};

/** ServicioFicha.obtenerFicha: alumno, datos académicos y ficha de la inscripción. */
export async function obtenerFichaPorInscripcion(
  supabase: ClienteSupabase,
  alumnoPeriodoId: string,
  tutorId: string,
): Promise<FichaDetalle | null> {
  if (!esUuid(alumnoPeriodoId)) return null;
  const { data, error } = await supabase.from("alumno_periodo").select(SELECT).eq("id", alumnoPeriodoId).maybeSingle();
  if (error) throw desdePostgrest(error);
  if (!data) return null;
  const f = data as unknown as Fila;
  const ficha = (Array.isArray(f.ficha) ? f.ficha[0] : f.ficha) as Exclude<Fila["ficha"], unknown[]> | undefined;
  const archivo = ficha?.archivo ?? null;
  return {
    alumnoPeriodoId: f.id,
    alumnoId: f.alumno.id,
    matricula: f.alumno.matricula,
    nombreCompleto: f.alumno.nombre_completo,
    correo: f.alumno.correo,
    telefono: f.alumno.telefono,
    curp: f.alumno.curp,
    domicilio: f.alumno.domicilio,
    fechaNacimiento: f.alumno.fecha_nacimiento,
    versionAlumno: f.alumno.version,
    grupoPeriodoId: f.grupo_periodo_id,
    carrera: f.grupo.carrera,
    semestre: f.grupo.semestre,
    claveGrupo: f.grupo.clave_grupo,
    grupo: etiquetaGrupo(f.grupo.semestre, f.grupo.clave_grupo),
    periodoId: f.periodo_id,
    periodoClave: f.periodo.clave,
    periodoNombre: f.periodo.nombre,
    fichaId: ficha?.id ?? null,
    promedioAnterior: ficha?.promedio_anterior ?? null,
    versionFicha: ficha?.version ?? null,
    actualizadaEn: ficha?.actualizada_en ?? null,
    actualizadaPorMi: ficha?.actualizada_por === tutorId,
    archivo: archivo
      ? {
          id: archivo.id,
          nombreOriginal: archivo.nombre_original,
          mimeType: archivo.mime_type,
          tamanoBytes: archivo.tamano_bytes,
          creadoEn: archivo.creado_en,
        }
      : null,
  };
}

/** Archivo asociado a una ficha (para la descarga controlada por el servidor). */
export async function obtenerArchivoDeFicha(
  supabase: ClienteSupabase,
  fichaId: string,
): Promise<{ objectKey: string; nombreOriginal: string; mimeType: string } | null> {
  if (!esUuid(fichaId)) return null;
  const { data, error } = await supabase
    .from("ficha_identificacion")
    .select("id, archivo:archivo_ficha!ficha_archivo_fk ( object_key, nombre_original, mime_type )")
    .eq("id", fichaId)
    .maybeSingle();
  if (error) throw desdePostgrest(error);
  const a = (data as unknown as { archivo: { object_key: string; nombre_original: string; mime_type: string } | null } | null)?.archivo;
  return a ? { objectKey: a.object_key, nombreOriginal: a.nombre_original, mimeType: a.mime_type } : null;
}
