import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { hoyInstitucional } from "@/shared/fechas/fechas";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { listarGruposAsignados, obtenerPeriodoActual } from "./alumno.repository";
import type { GrupoResumen, PeriodoResumen } from "./alumno.types";

export const COOKIE_GRUPO = "awgst_grupo";

export type Ambito = {
  /** Periodos con asignaciones del tutor (consulta de expedientes y reportes). */
  periodos: PeriodoResumen[];
  /** Periodo actual según la fecha de hoy: el único en el que se registra. */
  periodo: PeriodoResumen | null;
  /** Grupos asignados del periodo actual. */
  grupos: GrupoResumen[];
  grupo: GrupoResumen | null;
  /** Todos los grupos asignados, de cualquier periodo. */
  todosLosGrupos: GrupoResumen[];
};

/**
 * Ámbito de trabajo: el periodo actual se determina por la fecha de hoy
 * (zona institucional) y solo se trabaja con sus grupos. El grupo activo se
 * elige en el selector superior entre las asignaciones habilitadas.
 */
export const obtenerAmbito = cache(async (tutor: TutorActual): Promise<Ambito> => {
  const hoy = hoyInstitucional();
  const [{ grupos: todos, periodos }, periodo] = await Promise.all([
    listarGruposAsignados(tutor.supabase, tutor.id),
    obtenerPeriodoActual(tutor.supabase, hoy),
  ]);
  const almacen = await cookies();
  const grupos = periodo ? todos.filter((g) => g.periodoId === periodo.id) : [];
  const grupo = grupos.find((g) => g.id === almacen.get(COOKIE_GRUPO)?.value) ?? grupos[0] ?? null;
  return { periodos, periodo, grupos, grupo, todosLosGrupos: todos };
});
