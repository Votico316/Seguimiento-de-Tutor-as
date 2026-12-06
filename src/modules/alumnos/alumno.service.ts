import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { buscarInscripciones, obtenerInscripcion } from "./alumno.repository";
import type { AlumnoPeriodoResumen, Pagina } from "./alumno.types";
import { obtenerAmbito, type Ambito } from "./ambito.service";

/** ServicioAlumnos.buscarAlumnosAsignados: dentro del grupo o periodo activo. */
export async function buscarAlumnosAsignados(
  tutor: TutorActual,
  ambito: Ambito,
  { q, todosMisGrupos = false }: { q?: string; todosMisGrupos?: boolean } = {},
): Promise<Pagina<AlumnoPeriodoResumen>> {
  const grupoIds = todosMisGrupos ? ambito.grupos.map((g) => g.id) : ambito.grupo ? [ambito.grupo.id] : [];
  const items = await buscarInscripciones(tutor.supabase, { grupoIds, q });
  return { items, siguienteCursor: null };
}

/** ServicioAlumnos.obtenerAlumnoPeriodo: valida acceso a la inscripción. */
export async function obtenerAlumnoPeriodo(tutor: TutorActual, alumnoPeriodoId: string): Promise<AlumnoPeriodoResumen> {
  const inscripcion = await obtenerInscripcion(tutor.supabase, alumnoPeriodoId);
  if (!inscripcion) throw new ErrorAplicacion("NO_ENCONTRADO");
  return inscripcion;
}

/**
 * Inscripción en la que se va a registrar algo (HU-02 a HU-06): además del
 * acceso, exige que sea del periodo actual.
 */
export async function obtenerInscripcionVigente(tutor: TutorActual, alumnoPeriodoId: string): Promise<AlumnoPeriodoResumen> {
  const [inscripcion, ambito] = await Promise.all([obtenerAlumnoPeriodo(tutor, alumnoPeriodoId), obtenerAmbito(tutor)]);
  if (!ambito.periodo || inscripcion.periodoId !== ambito.periodo.id) {
    throw new ErrorAplicacion(
      "VALIDACION",
      ambito.periodo
        ? `Solo se puede registrar información en el periodo actual (${ambito.periodo.nombre}).`
        : "No hay un periodo académico vigente.",
      { alumnoPeriodoId: "El alumno no está inscrito en el periodo actual." },
    );
  }
  return inscripcion;
}

/**
 * Opciones del selector de alumno para un formulario de captura: alumnos del
 * grupo activo y, si llega una inscripción preseleccionada (por ejemplo desde
 * el expediente), se valida y se agrega aunque sea de otro grupo.
 */
export async function opcionesSelector(
  tutor: TutorActual,
  ambito: Ambito,
  preseleccion?: string | null,
): Promise<{ opciones: AlumnoPeriodoResumen[]; seleccion: AlumnoPeriodoResumen | null }> {
  const { items } = await buscarAlumnosAsignados(tutor, ambito);
  let seleccion = preseleccion ? items.find((i) => i.alumnoPeriodoId === preseleccion) ?? null : null;
  if (preseleccion && !seleccion) {
    const otra = await obtenerInscripcion(tutor.supabase, preseleccion);
    // Solo inscripciones del periodo actual (las anteriores son de consulta).
    if (otra && otra.periodoId === ambito.periodo?.id) {
      seleccion = otra;
      items.unshift(otra);
    }
  }
  return { opciones: items, seleccion: seleccion ?? items[0] ?? null };
}
