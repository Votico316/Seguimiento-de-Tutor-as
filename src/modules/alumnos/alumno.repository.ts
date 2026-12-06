import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { desdePostgrest } from "@/shared/errores/errores";
import {
  etiquetaGrupo,
  type AlumnoPeriodoResumen,
  type GrupoResumen,
  type PeriodoResumen,
} from "./alumno.types";

const SELECT_INSCRIPCION = `
  id, alumno_id, periodo_id, grupo_periodo_id,
  alumno!inner ( id, matricula, nombre_completo, correo, telefono, version ),
  grupo:grupo_periodo!alumno_periodo_grupo_fk ( id, clave_grupo, carrera, semestre ),
  periodo:periodo_academico ( id, clave, nombre, inicio, fin )
`;

type FilaInscripcion = {
  id: string;
  alumno_id: string;
  periodo_id: string;
  grupo_periodo_id: string;
  alumno: { id: string; matricula: string; nombre_completo: string; correo: string | null; telefono: string | null; version: number };
  grupo: { id: string; clave_grupo: string; carrera: string; semestre: number } | null;
  periodo: { id: string; clave: string; nombre: string; inicio: string; fin: string } | null;
};

function mapear(f: FilaInscripcion): AlumnoPeriodoResumen {
  const grupo = f.grupo ?? { id: f.grupo_periodo_id, clave_grupo: "?", carrera: "", semestre: 0 };
  const periodo = f.periodo ?? { id: f.periodo_id, clave: "", nombre: "", inicio: "", fin: "" };
  return {
    alumnoId: f.alumno.id,
    alumnoPeriodoId: f.id,
    periodoId: f.periodo_id,
    grupoPeriodoId: f.grupo_periodo_id,
    matricula: f.alumno.matricula,
    nombreCompleto: f.alumno.nombre_completo,
    correo: f.alumno.correo,
    telefono: f.alumno.telefono,
    versionAlumno: f.alumno.version,
    grupo: etiquetaGrupo(grupo.semestre, grupo.clave_grupo),
    claveGrupo: grupo.clave_grupo,
    carrera: grupo.carrera,
    semestre: grupo.semestre,
    periodo,
  };
}

/** Grupos con asignación habilitada del tutor (el RLS limita a los propios). */
export async function listarGruposAsignados(
  supabase: ClienteSupabase,
  tutorId: string,
): Promise<{ grupos: GrupoResumen[]; periodos: PeriodoResumen[] }> {
  const { data, error } = await supabase
    .from("asignacion_tutor")
    .select(
      "grupo_periodo_id, grupo:grupo_periodo ( id, periodo_id, clave_grupo, carrera, semestre, periodo:periodo_academico ( id, clave, nombre, inicio, fin ) )",
    )
    .eq("tutor_id", tutorId)
    .eq("habilitada", true);
  if (error) throw desdePostgrest(error);

  const grupos: GrupoResumen[] = [];
  const periodos = new Map<string, PeriodoResumen>();
  for (const fila of data ?? []) {
    const g = fila.grupo as unknown as {
      id: string; periodo_id: string; clave_grupo: string; carrera: string; semestre: number;
      periodo: PeriodoResumen | null;
    } | null;
    if (!g) continue;
    grupos.push({
      id: g.id,
      periodoId: g.periodo_id,
      claveGrupo: g.clave_grupo,
      carrera: g.carrera,
      semestre: g.semestre,
      etiqueta: etiquetaGrupo(g.semestre, g.clave_grupo),
    });
    if (g.periodo) periodos.set(g.periodo.id, g.periodo);
  }
  grupos.sort((a, b) => a.carrera.localeCompare(b.carrera) || a.semestre - b.semestre || a.claveGrupo.localeCompare(b.claveGrupo));
  const listaPeriodos = [...periodos.values()].sort((a, b) => b.inicio.localeCompare(a.inicio));
  return { grupos, periodos: listaPeriodos };
}

/**
 * Periodo actual: el último periodo que ya inició según la fecha institucional.
 * Es la misma regla que privado.periodo_actual() en la base (propuesta 07).
 */
export async function obtenerPeriodoActual(supabase: ClienteSupabase, hoy: string): Promise<PeriodoResumen | null> {
  const { data, error } = await supabase
    .from("periodo_academico")
    .select("id, clave, nombre, inicio, fin")
    .lte("inicio", hoy)
    .order("inicio", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw desdePostgrest(error);
  return data ?? null;
}

/** Busca inscripciones dentro de los grupos indicados (RLS aplica el ámbito). */
export async function buscarInscripciones(
  supabase: ClienteSupabase,
  { grupoIds, q }: { grupoIds: string[]; q?: string },
): Promise<AlumnoPeriodoResumen[]> {
  if (grupoIds.length === 0) return [];
  let consulta = supabase.from("alumno_periodo").select(SELECT_INSCRIPCION).in("grupo_periodo_id", grupoIds);
  const termino = limpiarTermino(q);
  if (termino) {
    consulta = consulta.or(`matricula.ilike.*${termino}*,nombre_completo.ilike.*${termino}*`, {
      referencedTable: "alumno",
    });
  }
  const { data, error } = await consulta.limit(1000);
  if (error) throw desdePostgrest(error);
  return ((data ?? []) as unknown as FilaInscripcion[])
    .map(mapear)
    .sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, "es"));
}

export async function obtenerInscripcion(
  supabase: ClienteSupabase,
  alumnoPeriodoId: string,
): Promise<AlumnoPeriodoResumen | null> {
  if (!esUuid(alumnoPeriodoId)) return null;
  const { data, error } = await supabase
    .from("alumno_periodo")
    .select(SELECT_INSCRIPCION)
    .eq("id", alumnoPeriodoId)
    .maybeSingle();
  if (error) throw desdePostgrest(error);
  return data ? mapear(data as unknown as FilaInscripcion) : null;
}

/** Todas las inscripciones autorizadas de un alumno (para el expediente). */
export async function inscripcionesDeAlumno(
  supabase: ClienteSupabase,
  alumnoId: string,
): Promise<AlumnoPeriodoResumen[]> {
  if (!esUuid(alumnoId)) return [];
  const { data, error } = await supabase.from("alumno_periodo").select(SELECT_INSCRIPCION).eq("alumno_id", alumnoId);
  if (error) throw desdePostgrest(error);
  return ((data ?? []) as unknown as FilaInscripcion[])
    .map(mapear)
    .sort((a, b) => b.periodo.inicio.localeCompare(a.periodo.inicio));
}

export function esUuid(valor: string | null | undefined): valor is string {
  return !!valor && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

/** Quita caracteres con significado en los filtros de PostgREST. */
export function limpiarTermino(q?: string | null) {
  return (q ?? "").replace(/[,()*%\\:"'.]/g, " ").trim().slice(0, 80);
}
