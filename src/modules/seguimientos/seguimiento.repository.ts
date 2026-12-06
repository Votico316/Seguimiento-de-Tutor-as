import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { codificarCursor, decodificarCursor } from "@/shared/datos/cursor";
import { resolverReintento } from "@/shared/datos/idempotencia";
import { desdePostgrest } from "@/shared/errores/errores";
import { limpiarTermino } from "@/modules/alumnos/alumno.repository";
import type { Pagina } from "@/modules/alumnos/alumno.types";
import type { FiltrosSeguimiento, SeguimientoDetalle } from "./seguimiento.schema";

type Fila = {
  id: string;
  alumno_periodo_id: string;
  tutor_id: string;
  fecha: string;
  avance: string;
  comentarios: string | null;
  creado_en: string;
};

const mapear = (f: Fila): SeguimientoDetalle => ({
  id: f.id,
  alumnoPeriodoId: f.alumno_periodo_id,
  tutorId: f.tutor_id,
  fecha: f.fecha,
  avance: f.avance,
  comentarios: f.comentarios,
  creadoEn: f.creado_en,
});

export async function insertarSeguimiento(
  supabase: ClienteSupabase,
  tutorId: string,
  fila: { alumno_periodo_id: string; operacion_id: string; fecha: string; avance: string; comentarios: string | null },
): Promise<SeguimientoDetalle> {
  const { data, error } = await supabase.from("seguimiento").insert(fila).select().single();
  if (!error) return mapear(data);
  if (error.code !== "23505") throw desdePostgrest(error);
  const { data: previo } = await supabase
    .from("seguimiento")
    .select()
    .eq("tutor_id", tutorId)
    .eq("operacion_id", fila.operacion_id)
    .maybeSingle();
  return mapear(resolverReintento(previo, fila));
}

/** Historial cronológico (más reciente primero) con filtros de fecha y texto. */
export async function listarSeguimientos(
  supabase: ClienteSupabase,
  alumnoPeriodoIds: string[],
  { desde, hasta, q, cursor }: FiltrosSeguimiento,
  limite = 10,
): Promise<Pagina<SeguimientoDetalle>> {
  let consulta = supabase
    .from("seguimiento")
    .select()
    .in("alumno_periodo_id", alumnoPeriodoIds)
    .order("fecha", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite + 1);
  if (desde) consulta = consulta.gte("fecha", desde);
  if (hasta) consulta = consulta.lte("fecha", hasta);
  const termino = limpiarTermino(q);
  if (termino) consulta = consulta.or(`avance.ilike.*${termino}*,comentarios.ilike.*${termino}*`);
  const c = decodificarCursor(cursor, 2);
  if (c) consulta = consulta.or(`fecha.lt.${c[0]},and(fecha.eq.${c[0]},id.lt.${c[1]})`);
  const { data, error } = await consulta;
  if (error) throw desdePostgrest(error);
  const filas = (data ?? []).map(mapear);
  const items = filas.slice(0, limite);
  const ultimo = items[items.length - 1];
  return { items, siguienteCursor: filas.length > limite && ultimo ? codificarCursor([ultimo.fecha, ultimo.id]) : null };
}
