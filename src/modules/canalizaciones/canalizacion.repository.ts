import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { codificarCursor, decodificarCursor } from "@/shared/datos/cursor";
import { resolverReintento } from "@/shared/datos/idempotencia";
import { desdePostgrest } from "@/shared/errores/errores";
import type { Pagina } from "@/modules/alumnos/alumno.types";
import type { CanalizacionDetalle, ServicioCanalizacion } from "./canalizacion.schema";

const SELECT = "*, servicio:servicio_canalizacion ( nombre )";

type Fila = {
  id: string;
  alumno_periodo_id: string;
  tutor_id: string;
  operacion_id: string;
  servicio_codigo: string;
  fecha: string;
  motivo: string;
  observaciones: string | null;
  estado: string;
  creada_en: string;
  servicio?: { nombre: string } | null;
};

const mapear = (f: Fila): CanalizacionDetalle => ({
  id: f.id,
  alumnoPeriodoId: f.alumno_periodo_id,
  tutorId: f.tutor_id,
  servicioCodigo: f.servicio_codigo,
  servicioNombre: f.servicio?.nombre ?? f.servicio_codigo,
  fecha: f.fecha,
  motivo: f.motivo,
  observaciones: f.observaciones,
  estado: f.estado,
  creadaEn: f.creada_en,
});

export async function listarServicios(supabase: ClienteSupabase): Promise<ServicioCanalizacion[]> {
  const { data, error } = await supabase.from("servicio_canalizacion").select("codigo, nombre").eq("activo", true).order("nombre");
  if (error) throw desdePostgrest(error);
  return data ?? [];
}

export async function insertarCanalizacion(
  supabase: ClienteSupabase,
  tutorId: string,
  fila: { alumno_periodo_id: string; operacion_id: string; servicio_codigo: string; fecha: string; motivo: string; observaciones: string | null },
): Promise<CanalizacionDetalle> {
  const { data, error } = await supabase.from("canalizacion").insert(fila).select(SELECT).single();
  if (!error) return mapear(data as unknown as Fila);
  if (error.code !== "23505") throw desdePostgrest(error);
  const { data: previo } = await supabase
    .from("canalizacion")
    .select(SELECT)
    .eq("tutor_id", tutorId)
    .eq("operacion_id", fila.operacion_id)
    .maybeSingle();
  return mapear(resolverReintento(previo as unknown as Fila | null, fila));
}

export async function listarCanalizaciones(
  supabase: ClienteSupabase,
  alumnoPeriodoIds: string[],
  { cursor, limite = 20 }: { cursor?: string | null; limite?: number } = {},
): Promise<Pagina<CanalizacionDetalle>> {
  let q = supabase
    .from("canalizacion")
    .select(SELECT)
    .in("alumno_periodo_id", alumnoPeriodoIds)
    .order("fecha", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite + 1);
  const c = decodificarCursor(cursor, 2);
  if (c) q = q.or(`fecha.lt.${c[0]},and(fecha.eq.${c[0]},id.lt.${c[1]})`);
  const { data, error } = await q;
  if (error) throw desdePostgrest(error);
  const filas = ((data ?? []) as unknown as Fila[]).map(mapear);
  const items = filas.slice(0, limite);
  const ultimo = items[items.length - 1];
  return { items, siguienteCursor: filas.length > limite && ultimo ? codificarCursor([ultimo.fecha, ultimo.id]) : null };
}

export async function obtenerCanalizacion(supabase: ClienteSupabase, id: string): Promise<CanalizacionDetalle | null> {
  const { data, error } = await supabase.from("canalizacion").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw desdePostgrest(error);
  return data ? mapear(data as unknown as Fila) : null;
}
