"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { COOKIE_GRUPO, obtenerAmbito } from "./ambito.service";

const OPCIONES = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 180 };

/** Cambia el grupo activo de la pantalla (solo grupos del periodo actual). */
export async function cambiarAmbito(formData: FormData) {
  const tutor = await requerirTutorOperacion();
  const { grupos } = await obtenerAmbito(tutor);
  const grupoId = String(formData.get("grupoId") ?? "");
  if (grupoId && grupos.some((g) => g.id === grupoId)) {
    (await cookies()).set(COOKIE_GRUPO, grupoId, OPCIONES);
  }
  revalidatePath("/", "layout");
}
