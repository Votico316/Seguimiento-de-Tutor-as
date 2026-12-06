import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { buscarAlumnosAsignados } from "@/modules/alumnos/alumno.service";
import type { AlumnoPeriodoResumen } from "@/modules/alumnos/alumno.types";
import type { Ambito } from "@/modules/alumnos/ambito.service";
import {
  listarActividades,
  todasLasActividades,
  type ActividadTutoria,
} from "@/modules/expediente/consulta-actividades";
import { desdePostgrest } from "@/shared/errores/errores";
import { esFechaValida, hoyInstitucional, mesDe, rangoMes } from "@/shared/fechas/fechas";

export type ActividadConAlumno = ActividadTutoria & { alumno: AlumnoPeriodoResumen | undefined };

export type Panel = {
  alumnos: number;
  fichas: number;
  seguimientos: number;
  recientes: ActividadConAlumno[];
  mes: string;
  diasConActividad: Set<string>;
  dia: string | null;
  delDia: ActividadConAlumno[];
};

async function contar(tutor: TutorActual, tabla: "ficha_identificacion" | "seguimiento", ids: string[]) {
  if (ids.length === 0) return 0;
  const { count, error } = await tutor.supabase.from(tabla).select("id", { count: "exact", head: true }).in("alumno_periodo_id", ids);
  if (error) throw desdePostgrest(error);
  return count ?? 0;
}

/**
 * Panel de inicio del grupo activo: conteos, actividad reciente y calendario
 * con los días que tienen actividades registradas (sin datos de ejemplo).
 */
export async function obtenerPanel(
  tutor: TutorActual,
  ambito: Ambito,
  { mes, dia }: { mes?: string; dia?: string },
): Promise<Panel> {
  const hoy = hoyInstitucional();
  const mesValido = mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : mesDe(hoy);
  const diaValido = dia && esFechaValida(dia) && mesDe(dia) === mesValido ? dia : mesDe(hoy) === mesValido ? hoy : null;

  const { items } = await buscarAlumnosAsignados(tutor, ambito);
  const porId = new Map(items.map((i) => [i.alumnoPeriodoId, i]));
  const ids = [...porId.keys()];
  const conAlumno = (a: ActividadTutoria): ActividadConAlumno => ({ ...a, alumno: porId.get(a.alumnoPeriodoId) });

  const rango = rangoMes(mesValido);
  const [fichas, seguimientos, recientes, delMes] = await Promise.all([
    contar(tutor, "ficha_identificacion", ids),
    contar(tutor, "seguimiento", ids),
    ids.length ? listarActividades(tutor.supabase, { alumnoPeriodoIds: ids }, { limite: 5 }) : Promise.resolve({ items: [] }),
    todasLasActividades(tutor.supabase, { alumnoPeriodoIds: ids, ...rango }),
  ]);

  return {
    alumnos: items.length,
    fichas,
    seguimientos,
    recientes: recientes.items.map(conAlumno),
    mes: mesValido,
    diasConActividad: new Set(delMes.map((a) => a.fecha)),
    dia: diaValido,
    delDia: diaValido ? delMes.filter((a) => a.fecha === diaValido).map(conAlumno) : [],
  };
}
