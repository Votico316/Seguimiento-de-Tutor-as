import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { codificarCursor, decodificarCursor } from "@/shared/datos/cursor";
import { resolverReintento } from "@/shared/datos/idempotencia";
import { desdePostgrest } from "@/shared/errores/errores";
import type { Pagina } from "@/modules/alumnos/alumno.types";
import type { EntrevistaDetalle } from "./entrevista.schema";

type Fila = {
  id: string;
  alumno_periodo_id: string;
  tutor_id: string;
  fecha: string;
  version_cuestionario: string;
  respuestas: unknown;
  observaciones: string | null;
  diagnostico: string | null;
  creada_en: string;
};

const mapear = (f: Fila): EntrevistaDetalle => ({
  id: f.id,
  alumnoPeriodoId: f.alumno_periodo_id,
  tutorId: f.tutor_id,
  fecha: f.fecha,
  versionCuestionario: f.version_cuestionario,
  respuestas: (f.respuestas ?? {}) as Record<string, string>,
  observaciones: f.observaciones,
  diagnostico: f.diagnostico,
  creadaEn: f.creada_en,
});

export async function insertarEntrevista(
  supabase: ClienteSupabase,
  tutorId: string,
  fila: {
    alumno_periodo_id: string;
    operacion_id: string;
    fecha: string;
    version_cuestionario: string;
    respuestas: Record<string, string>;
    observaciones: string | null;
    diagnostico: string | null;
  },
): Promise<EntrevistaDetalle> {
  const { data, error } = await supabase.from("entrevista").insert(fila).select().single();
  if (!error) return mapear(data as Fila);
  if (error.code !== "23505") throw desdePostgrest(error);
  const { data: previo } = await supabase
    .from("entrevista")
    .select()
    .eq("tutor_id", tutorId)
    .eq("operacion_id", fila.operacion_id)
    .maybeSingle();
  return mapear(resolverReintento(previo as Fila | null, fila) as Fila);
}

export async function listarEntrevistas(
  supabase: ClienteSupabase,
  alumnoPeriodoIds: string[],
  { cursor, limite = 20 }: { cursor?: string | null; limite?: number } = {},
): Promise<Pagina<EntrevistaDetalle>> {
  let q = supabase
    .from("entrevista")
    .select()
    .in("alumno_periodo_id", alumnoPeriodoIds)
    .order("fecha", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite + 1);
  const c = decodificarCursor(cursor, 2);
  if (c) q = q.or(`fecha.lt.${c[0]},and(fecha.eq.${c[0]},id.lt.${c[1]})`);
  const { data, error } = await q;
  if (error) throw desdePostgrest(error);
  const filas = ((data ?? []) as Fila[]).map(mapear);
  const items = filas.slice(0, limite);
  const ultimo = items[items.length - 1];
  return { items, siguienteCursor: filas.length > limite && ultimo ? codificarCursor([ultimo.fecha, ultimo.id]) : null };
}

export async function obtenerEntrevista(supabase: ClienteSupabase, id: string): Promise<EntrevistaDetalle | null> {
  const { data, error } = await supabase.from("entrevista").select().eq("id", id).maybeSingle();
  if (error) throw desdePostgrest(error);
  return data ? mapear(data as Fila) : null;
}
