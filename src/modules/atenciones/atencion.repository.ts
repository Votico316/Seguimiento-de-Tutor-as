import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { codificarCursor, decodificarCursor } from "@/shared/datos/cursor";
import { resolverReintento } from "@/shared/datos/idempotencia";
import { desdePostgrest } from "@/shared/errores/errores";
import type { Pagina } from "@/modules/alumnos/alumno.types";
import type { AtencionDetalle, MotivoAtencion } from "./atencion.schema";

type Fila = {
  id: string;
  alumno_periodo_id: string;
  tutor_id: string;
  operacion_id: string;
  ocurrida_en: string;
  motivo: string;
  notas_acuerdos: string;
  creada_en: string;
};

const mapear = (f: Fila): AtencionDetalle => ({
  id: f.id,
  alumnoPeriodoId: f.alumno_periodo_id,
  tutorId: f.tutor_id,
  ocurridaEn: f.ocurrida_en,
  motivo: f.motivo as MotivoAtencion,
  notasAcuerdos: f.notas_acuerdos,
  creadaEn: f.creada_en,
});

export async function insertarAtencion(
  supabase: ClienteSupabase,
  tutorId: string,
  fila: { alumno_periodo_id: string; operacion_id: string; ocurrida_en: string; motivo: MotivoAtencion; notas_acuerdos: string },
): Promise<AtencionDetalle> {
  const { data, error } = await supabase.from("atencion").insert(fila).select().single();
  if (!error) return mapear(data);
  if (error.code !== "23505") throw desdePostgrest(error);
  const { data: previo } = await supabase
    .from("atencion")
    .select()
    .eq("tutor_id", tutorId)
    .eq("operacion_id", fila.operacion_id)
    .maybeSingle();
  return mapear(resolverReintento(previo, fila));
}

export async function listarAtenciones(
  supabase: ClienteSupabase,
  alumnoPeriodoIds: string[],
  { cursor, limite = 20 }: { cursor?: string | null; limite?: number } = {},
): Promise<Pagina<AtencionDetalle>> {
  let q = supabase
    .from("atencion")
    .select()
    .in("alumno_periodo_id", alumnoPeriodoIds)
    .order("ocurrida_en", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite + 1);
  const c = decodificarCursor(cursor, 2);
  if (c) q = q.or(`ocurrida_en.lt.${c[0]},and(ocurrida_en.eq.${c[0]},id.lt.${c[1]})`);
  const { data, error } = await q;
  if (error) throw desdePostgrest(error);
  const filas = (data ?? []).map(mapear);
  const hay = filas.length > limite;
  const items = filas.slice(0, limite);
  const ultimo = items[items.length - 1];
  return { items, siguienteCursor: hay && ultimo ? codificarCursor([ultimo.ocurridaEn, ultimo.id]) : null };
}
