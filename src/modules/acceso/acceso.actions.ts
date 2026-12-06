"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteServidor } from "@/shared/auth/supabase-server";

const credencialesSchema = z.object({
  correo: z.string().trim().min(1, "Escribe tu correo institucional.").email("Escribe un correo válido."),
  contrasena: z.string().min(1, "Escribe tu contraseña."),
  siguiente: z.string().optional(),
});

export type EstadoAcceso = {
  mensaje?: string;
  campos?: Partial<Record<"correo" | "contrasena", string>>;
  correo?: string;
};

function destinoSeguro(siguiente?: string) {
  return siguiente && siguiente.startsWith("/") && !siguiente.startsWith("//") && !siguiente.startsWith("/iniciar-sesion")
    ? siguiente
    : "/inicio";
}

/** HU-01: inicia sesión con correo y contraseña de un tutor habilitado. */
export async function iniciarSesion(_prev: EstadoAcceso, formData: FormData): Promise<EstadoAcceso> {
  const entrada = credencialesSchema.safeParse({
    correo: formData.get("correo"),
    contrasena: formData.get("contrasena"),
    siguiente: formData.get("siguiente") ?? undefined,
  });
  if (!entrada.success) {
    const campos: EstadoAcceso["campos"] = {};
    for (const issue of entrada.error.issues) {
      const k = issue.path[0] as "correo" | "contrasena";
      campos[k] ??= issue.message;
    }
    return { campos, correo: String(formData.get("correo") ?? "") };
  }

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: entrada.data.correo,
    password: entrada.data.contrasena,
  });
  if (error || !data.user) {
    return { mensaje: "Credenciales inválidas", correo: entrada.data.correo };
  }

  // Solo los tutores con perfil habilitado pueden usar el sistema.
  const { data: perfil } = await supabase
    .from("tutor")
    .select("habilitado")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!perfil?.habilitado) {
    await supabase.auth.signOut();
    return { mensaje: "Tu cuenta no está autorizada para usar el sistema.", correo: entrada.data.correo };
  }

  redirect(destinoSeguro(entrada.data.siguiente));
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/iniciar-sesion");
}
