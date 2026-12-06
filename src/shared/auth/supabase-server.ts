import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configSupabase } from "./config";
import type { Database } from "./database.types";

export type ClienteSupabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/**
 * Cliente Supabase por petición con la sesión del tutor (clave pública).
 * Todas las consultas pasan por el RLS de la base. La clave administrativa
 * nunca se usa en la aplicación.
 */
export async function crearClienteServidor() {
  const almacen = await cookies();
  const { url, clave } = configSupabase();
  return createServerClient<Database>(url, clave, {
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(lista) {
        try {
          lista.forEach(({ name, value, options }) => almacen.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: el proxy renueva la sesión.
        }
      },
    },
  });
}
