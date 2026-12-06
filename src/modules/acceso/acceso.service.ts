import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { crearClienteServidor, type ClienteSupabase } from "@/shared/auth/supabase-server";
import { ErrorAplicacion } from "@/shared/errores/errores";

export type TutorActual = {
  id: string;
  nombre: string;
  correo: string;
  supabase: ClienteSupabase;
};

type EstadoSesion =
  | { estado: "sin_sesion" }
  | { estado: "no_autorizado" }
  | { estado: "ok"; tutor: TutorActual };

/**
 * Obtiene el usuario de Supabase Auth (token verificado) y comprueba que
 * tenga perfil de tutor habilitado. Se memoriza durante la petición.
 */
export const obtenerSesion = cache(async (): Promise<EstadoSesion> => {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { estado: "sin_sesion" };

  const { data: perfil } = await supabase
    .from("tutor")
    .select("id, nombre, habilitado")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!perfil || !perfil.habilitado) return { estado: "no_autorizado" };

  return {
    estado: "ok",
    tutor: { id: perfil.id, nombre: perfil.nombre, correo: String(claims.email ?? ""), supabase },
  };
});

/** Para páginas: redirige a la pantalla de acceso si no hay tutor habilitado. */
export async function requerirTutor(): Promise<TutorActual> {
  const sesion = await obtenerSesion();
  if (sesion.estado === "sin_sesion") redirect("/iniciar-sesion");
  if (sesion.estado === "no_autorizado") redirect("/iniciar-sesion?motivo=no_autorizado");
  return sesion.tutor;
}

/** Para acciones y Route Handlers: lanza SIN_SESION en lugar de redirigir. */
export async function requerirTutorOperacion(): Promise<TutorActual> {
  const sesion = await obtenerSesion();
  if (sesion.estado !== "ok") throw new ErrorAplicacion("SIN_SESION");
  return sesion.tutor;
}
