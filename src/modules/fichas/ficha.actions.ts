"use server";
import { revalidatePath } from "next/cache";
import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { ejecutar } from "@/shared/errores/resultado";
import { guardarFicha, registrarAlumno } from "./ficha.service";

export async function guardarFichaAccion(entrada: unknown) {
  return ejecutar(async () => {
    const tutor = await requerirTutorOperacion();
    const r = await guardarFicha(tutor, await obtenerAmbito(tutor), entrada);
    revalidatePath("/", "layout");
    return r;
  }, "Ficha guardada.");
}

export async function registrarAlumnoAccion(entrada: unknown) {
  return ejecutar(async () => {
    const tutor = await requerirTutorOperacion();
    const r = await registrarAlumno(tutor, await obtenerAmbito(tutor), entrada);
    revalidatePath("/", "layout");
    return r;
  }, "Alumno registrado.");
}
