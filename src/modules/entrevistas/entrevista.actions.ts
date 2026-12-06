"use server";
import { revalidatePath } from "next/cache";
import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { ejecutar } from "@/shared/errores/resultado";
import { registrarEntrevista } from "./entrevista.service";

export async function registrarEntrevistaAccion(entrada: unknown) {
  return ejecutar(async () => {
    const tutor = await requerirTutorOperacion();
    const e = await registrarEntrevista(tutor, entrada);
    revalidatePath("/expedientes", "layout");
    revalidatePath("/inicio");
    return { id: e.id };
  }, "Entrevista guardada en el expediente del alumno.");
}
