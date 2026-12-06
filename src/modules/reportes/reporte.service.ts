import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { buscarInscripciones } from "@/modules/alumnos/alumno.repository";
import type { GrupoResumen, PeriodoResumen } from "@/modules/alumnos/alumno.types";
import type { Ambito } from "@/modules/alumnos/ambito.service";
import {
  ETIQUETA_TIPO,
  resumir,
  todasLasActividades,
  type ResumenActividades,
  type TipoActividad,
} from "@/modules/expediente/consulta-actividades";
import { erroresPorCampo } from "@/shared/datos/esquemas";
import { fechaDocumento, renderizar, type Descarga, type Formato } from "@/shared/documentos/generador";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { partesInstitucionales } from "@/shared/fechas/fechas";
import { filtrosReporteSchema, GRUPO_TODOS, TIPOS_REPORTE, type TipoReporte } from "./reporte.schema";

export type FiltrosReporte = {
  tipo: TipoReporte;
  periodo: PeriodoResumen;
  /** Valor elegido en el selector: un grupo o "todos". */
  grupo: string;
  grupos: GrupoResumen[];
  desde: string;
  hasta: string;
};

export type FilaReporte = {
  id: string;
  tipo: TipoActividad;
  matricula: string;
  nombreAlumno: string;
  grupo: string;
  actividad: string;
  fecha: string;
};

export type DatosReporte = {
  filtros: FiltrosReporte;
  resumen: ResumenActividades;
  detalle: FilaReporte[];
  generadoEn: string;
};

/**
 * Valida la entrada (parámetros de la URL) y completa los valores por defecto:
 * periodo y grupo activos y el rango completo del periodo. Solo acepta
 * periodos y grupos de las asignaciones habilitadas del tutor.
 */
export function resolverFiltros(
  ambito: Ambito,
  entrada: Record<string, string | undefined>,
): { filtros: FiltrosReporte | null; errores: Record<string, string> } {
  const r = filtrosReporteSchema.safeParse(entrada);
  if (!r.success) return { filtros: null, errores: erroresPorCampo(r.error) };
  const f = r.data;

  const periodo = f.periodo ? ambito.periodos.find((p) => p.id === f.periodo) : ambito.periodo;
  if (!periodo) {
    return { filtros: null, errores: f.periodo ? { periodo: "El periodo no corresponde a tus asignaciones." } : {} };
  }
  const gruposPeriodo = ambito.todosLosGrupos.filter((g) => g.periodoId === periodo.id);
  const porDefecto = ambito.grupo && ambito.grupo.periodoId === periodo.id ? ambito.grupo.id : GRUPO_TODOS;
  const grupo = f.grupo ?? porDefecto;
  const grupos = grupo === GRUPO_TODOS ? gruposPeriodo : gruposPeriodo.filter((g) => g.id === grupo);
  if (grupos.length === 0 && grupo !== GRUPO_TODOS) {
    return { filtros: null, errores: { grupo: "El grupo no pertenece al periodo seleccionado." } };
  }
  return {
    filtros: { tipo: f.tipo, periodo, grupo, grupos, desde: f.desde ?? periodo.inicio, hasta: f.hasta ?? periodo.fin },
    errores: {},
  };
}

/**
 * ServicioReportes.previsualizar: calcula resumen y detalle a partir del mismo
 * conjunto autorizado (RLS del tutor). La descarga usa esta misma función.
 */
export async function previsualizar(tutor: TutorActual, filtros: FiltrosReporte): Promise<DatosReporte> {
  const inscripciones = await buscarInscripciones(tutor.supabase, { grupoIds: filtros.grupos.map((g) => g.id) });
  const porId = new Map(inscripciones.map((i) => [i.alumnoPeriodoId, i]));
  const actividades = await todasLasActividades(tutor.supabase, {
    alumnoPeriodoIds: [...porId.keys()],
    desde: filtros.desde,
    hasta: filtros.hasta,
    tipos: [...TIPOS_REPORTE[filtros.tipo].tipos],
  });
  const detalle = actividades
    .map((a): FilaReporte => {
      const i = porId.get(a.alumnoPeriodoId);
      return {
        id: a.id,
        tipo: a.tipo,
        matricula: i?.matricula ?? "",
        nombreAlumno: i?.nombreCompleto ?? "",
        grupo: i?.grupo ?? "",
        actividad: ETIQUETA_TIPO[a.tipo],
        fecha: a.fecha,
      };
    })
    .sort(
      (x, y) =>
        x.fecha.localeCompare(y.fecha) ||
        x.nombreAlumno.localeCompare(y.nombreAlumno, "es") ||
        x.actividad.localeCompare(y.actividad, "es") ||
        x.id.localeCompare(y.id),
    );
  return { filtros, resumen: resumir(actividades), detalle, generadoEn: new Date().toISOString() };
}

/** ServicioReportes.exportar: llena la plantilla oficial HU-08 (DOCX o PDF). */
export async function exportar(tutor: TutorActual, filtros: FiltrosReporte, formato: Formato): Promise<Descarga> {
  const d = await previsualizar(tutor, filtros);
  const { fecha } = partesInstitucionales(d.generadoEn);
  return renderizar({
    plantilla: "AWGST_Reporte_Tutoria_HU08.docx",
    formato,
    nombre: `Reporte_${filtros.tipo}_${filtros.periodo.clave || "periodo"}_${filtros.desde}_${filtros.hasta}`,
    valores: {
      tipoReporte: TIPOS_REPORTE[filtros.tipo].etiqueta,
      periodoAcademico: filtros.periodo.nombre,
      tutor: tutor.nombre,
      grupos: filtros.grupos.map((g) => g.etiqueta).join(", "),
      rangoFechas: `${fechaDocumento(filtros.desde)} al ${fechaDocumento(filtros.hasta)}`,
      fechaGeneracion: fechaDocumento(fecha),
      totalEntrevistas: String(d.resumen.entrevista),
      totalAtenciones: String(d.resumen.atencion),
      totalSeguimientos: String(d.resumen.seguimiento),
      totalCanalizaciones: String(d.resumen.canalizacion),
      totalActividades: String(d.resumen.total),
    },
    repetidas: {
      prefijo: "detalle_",
      filas: d.detalle.map((f) => ({
        matricula: f.matricula,
        nombreAlumno: f.nombreAlumno,
        grupo: f.grupo,
        actividad: f.actividad,
        fecha: fechaDocumento(f.fecha),
      })),
      vacio: "Sin actividades en el rango seleccionado",
    },
  });
}

export function exigirFiltros(r: ReturnType<typeof resolverFiltros>): FiltrosReporte {
  if (!r.filtros) throw new ErrorAplicacion("VALIDACION", Object.values(r.errores)[0] ?? "Revisa los filtros del reporte.", r.errores);
  return r.filtros;
}
