import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { codificarCursor, decodificarCursor } from "@/shared/datos/cursor";
import { desdePostgrest } from "@/shared/errores/errores";
import type { Pagina } from "@/modules/alumnos/alumno.types";

export const TIPOS_ACTIVIDAD = ["entrevista", "atencion", "seguimiento", "canalizacion"] as const;
export type TipoActividad = (typeof TIPOS_ACTIVIDAD)[number];

export const ETIQUETA_TIPO: Record<TipoActividad, string> = {
  entrevista: "Entrevista individual",
  atencion: "Atención individual",
  seguimiento: "Seguimiento",
  canalizacion: "Canalización",
};

export const ETIQUETA_TIPO_PLURAL: Record<TipoActividad, string> = {
  entrevista: "Entrevistas",
  atencion: "Atenciones",
  seguimiento: "Seguimientos",
  canalizacion: "Canalizaciones",
};

export type ActividadTutoria = {
  id: string;
  tipo: TipoActividad;
  alumnoPeriodoId: string;
  tutorId: string;
  fecha: string; // Día institucional YYYY-MM-DD
};

export type FiltrosActividad = {
  alumnoPeriodoIds: string[];
  desde?: string;
  hasta?: string;
  tipos?: TipoActividad[];
};

export type ResumenActividades = Record<TipoActividad, number> & { total: number };

function base(supabase: ClienteSupabase, f: FiltrosActividad) {
  let q = supabase.from("actividad_tutoria").select("id, tipo, alumno_periodo_id, tutor_id, fecha").in("alumno_periodo_id", f.alumnoPeriodoIds);
  if (f.desde) q = q.gte("fecha", f.desde);
  if (f.hasta) q = q.lte("fecha", f.hasta);
  if (f.tipos?.length) q = q.in("tipo", f.tipos);
  return q;
}

const mapear = (r: { id: string | null; tipo: string | null; alumno_periodo_id: string | null; tutor_id: string | null; fecha: string | null }): ActividadTutoria => ({
  id: r.id ?? "",
  tipo: (r.tipo ?? "entrevista") as TipoActividad,
  alumnoPeriodoId: r.alumno_periodo_id ?? "",
  tutorId: r.tutor_id ?? "",
  fecha: r.fecha ?? "",
});

/**
 * ConsultaActividades.listar: proyección de la vista actividad_tutoria
 * (security_invoker, aplica el RLS del tutor). Orden: fecha, tipo e ID.
 */
export async function listarActividades(
  supabase: ClienteSupabase,
  filtros: FiltrosActividad,
  { cursor, limite = 20 }: { cursor?: string | null; limite?: number } = {},
): Promise<Pagina<ActividadTutoria>> {
  if (filtros.alumnoPeriodoIds.length === 0) return { items: [], siguienteCursor: null };
  let q = base(supabase, filtros)
    .order("fecha", { ascending: false })
    .order("tipo", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite + 1);
  const c = decodificarCursor(cursor, 3);
  if (c) q = q.or(`fecha.lt.${c[0]},and(fecha.eq.${c[0]},tipo.lt.${c[1]}),and(fecha.eq.${c[0]},tipo.eq.${c[1]},id.lt.${c[2]})`);
  const { data, error } = await q;
  if (error) throw desdePostgrest(error);
  const filas = (data ?? []).map(mapear);
  const items = filas.slice(0, limite);
  const u = items[items.length - 1];
  return { items, siguienteCursor: filas.length > limite && u ? codificarCursor([u.fecha, u.tipo, u.id]) : null };
}

/**
 * Todas las actividades del conjunto autorizado (para reportes y calendario).
 * Divide las inscripciones en bloques para no exceder el largo de la URL.
 */
export async function todasLasActividades(supabase: ClienteSupabase, filtros: FiltrosActividad): Promise<ActividadTutoria[]> {
  const resultado: ActividadTutoria[] = [];
  const tamBloque = 150;
  const tam = 1000;
  for (let i = 0; i < filtros.alumnoPeriodoIds.length; i += tamBloque) {
    const bloque = { ...filtros, alumnoPeriodoIds: filtros.alumnoPeriodoIds.slice(i, i + tamBloque) };
    for (let desde = 0; ; desde += tam) {
      const { data, error } = await base(supabase, bloque)
        .order("fecha", { ascending: false })
        .order("tipo", { ascending: false })
        .order("id", { ascending: false })
        .range(desde, desde + tam - 1);
      if (error) throw desdePostgrest(error);
      resultado.push(...(data ?? []).map(mapear));
      if (!data || data.length < tam) break;
    }
  }
  return resultado.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.tipo.localeCompare(a.tipo) || b.id.localeCompare(a.id));
}

/** ConsultaActividades.resumir: conteos por tipo del mismo conjunto. */
export function resumir(actividades: ActividadTutoria[]): ResumenActividades {
  const r = { entrevista: 0, atencion: 0, seguimiento: 0, canalizacion: 0, total: 0 };
  for (const a of actividades) {
    r[a.tipo] += 1;
    r.total += 1;
  }
  return r;
}
