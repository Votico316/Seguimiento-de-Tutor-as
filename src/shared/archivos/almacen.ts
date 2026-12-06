import "server-only";
import type { ClienteSupabase } from "@/shared/auth/supabase-server";
import { ErrorAplicacion } from "@/shared/errores/errores";

/** Adaptador de Storage privado (bucket "fichas"). */
export const BUCKET_FICHAS = "fichas";
export const TAMANO_MAXIMO = 10 * 1024 * 1024; // 10 MiB, igual que la base

export async function leerArchivo(supabase: ClienteSupabase, objectKey: string): Promise<Buffer> {
  const { data, error } = await supabase.storage.from(BUCKET_FICHAS).download(objectKey);
  if (error || !data) {
    console.error("[AWGST] Lectura de Storage", error?.name ?? "sin datos");
    throw new ErrorAplicacion("NO_ENCONTRADO", "No se encontró el archivo de la ficha o no tienes acceso a él.");
  }
  return Buffer.from(await data.arrayBuffer());
}
