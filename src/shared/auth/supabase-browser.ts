"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

let cliente: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Cliente del navegador. Solo se usa para subir la ficha a Storage privado. */
export function clienteNavegador() {
  if (!cliente) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const clave =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    cliente = createBrowserClient<Database>(url, clave);
  }
  return cliente;
}
