import "server-only";
import { requerirTutor } from "@/modules/acceso/acceso.service";
import { opcionesSelector } from "./alumno.service";
import { nombreCarrera } from "./alumno.types";
import { obtenerAmbito } from "./ambito.service";
import type { OpcionAlumno } from "./SelectorAlumno";

/**
 * Datos comunes de las pantallas de captura (HU-02 a HU-06): tutor, ámbito
 * activo, opciones del selector de alumno y la inscripción seleccionada.
 */
export async function prepararCaptura(params: Record<string, string | string[] | undefined>) {
  const tutor = await requerirTutor();
  const ambito = await obtenerAmbito(tutor);
  const preseleccion = typeof params.alumno === "string" ? params.alumno : null;
  const { opciones, seleccion } = await opcionesSelector(tutor, ambito, preseleccion);
  const opcionesSelect: OpcionAlumno[] = opciones.map((o) => ({
    alumnoPeriodoId: o.alumnoPeriodoId,
    alumnoId: o.alumnoId,
    etiqueta: `${o.nombreCompleto} · ${o.matricula}`,
    nombreCompleto: o.nombreCompleto,
    matricula: o.matricula,
    carrera: nombreCarrera(o.carrera),
    grupo: o.grupo,
  }));
  const contexto = {
    carrera: seleccion?.carrera ?? ambito.grupo?.carrera,
    semestre: seleccion?.semestre ?? ambito.grupo?.semestre,
    claveGrupo: seleccion?.claveGrupo ?? ambito.grupo?.claveGrupo,
    periodo: seleccion?.periodo.nombre ?? ambito.periodo?.nombre,
    tutor: tutor.nombre,
  };
  return { tutor, ambito, opciones: opcionesSelect, seleccion, contexto };
}
