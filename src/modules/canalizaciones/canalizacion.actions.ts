"use server";
import { revalidatePath } from "next/cache";
import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { ejecutar } from "@/shared/errores/resultado";
import { registrarCanalizacion } from "./canalizacion.service";

export async function registrarCanalizacionAccion(entrada: unknown) {
  return ejecutar(async () => {
    const tutor = await requerirTutorOperacion();
    const c = await registrarCanalizacion(tutor, entrada);
    revalidatePath("/canalizaciones");
    revalidatePath("/expedientes", "layout");
    revalidatePath("/inicio");
    return { id: c.id };
  }, "Canalización guardada. Ya puedes descargar el formato.");
}
