"use server";
import { revalidatePath } from "next/cache";
import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { ejecutar } from "@/shared/errores/resultado";
import { registrarSeguimiento } from "./seguimiento.service";

export async function registrarSeguimientoAccion(entrada: unknown) {
  return ejecutar(async () => {
    const tutor = await requerirTutorOperacion();
    const s = await registrarSeguimiento(tutor, entrada);
    revalidatePath("/seguimientos");
    revalidatePath("/expedientes", "layout");
    revalidatePath("/inicio");
    return { id: s.id };
  }, "Avance guardado.");
}
