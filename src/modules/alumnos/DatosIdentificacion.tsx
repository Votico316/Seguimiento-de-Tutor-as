import { Campo, Campos, Entrada } from "@/shared/ui/campos";
import type { OpcionAlumno } from "./SelectorAlumno";

/**
 * Bloque "Datos de identificación" de los formatos oficiales: datos del alumno
 * y del tutor que la aplicación toma del padrón y de la sesión (solo lectura).
 */
export function DatosIdentificacion({ alumno, tutor }: { alumno?: OpcionAlumno; tutor: string }) {
  return (
    <Campos className="mt-[15px]">
      <Campo etiqueta="Número de control o matrícula" htmlFor="id-matricula">
        <Entrada id="id-matricula" value={alumno?.matricula ?? ""} readOnly />
      </Campo>
      <Campo etiqueta="Carrera" htmlFor="id-carrera">
        <Entrada id="id-carrera" value={alumno?.carrera ?? ""} readOnly />
      </Campo>
      <Campo etiqueta="Grupo" htmlFor="id-grupo">
        <Entrada id="id-grupo" value={alumno?.grupo ?? ""} readOnly />
      </Campo>
      <Campo etiqueta="Nombre del tutor" htmlFor="id-tutor">
        <Entrada id="id-tutor" value={tutor} readOnly />
      </Campo>
    </Campos>
  );
}
