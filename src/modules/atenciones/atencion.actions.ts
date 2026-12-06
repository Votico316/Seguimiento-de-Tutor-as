"use server";
import { revalidatePath } from "next/cache";
import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { ejecutar } from "@/shared/errores/resultado";
import { registrarAtencion } from "./atencion.service";

export async function registrarAtencionAccion(entrada: unknown) {
  return ejecutar(async () => {
    const tutor = await requerirTutorOperacion();
    const atencion = await registrarAtencion(tutor, entrada);
    revalidatePath("/expedientes", "layout");
    revalidatePath("/inicio");
    return { id: atencion.id, alumnoPeriodoId: atencion.alumnoPeriodoId };
  }, "Atención registrada.");
}
