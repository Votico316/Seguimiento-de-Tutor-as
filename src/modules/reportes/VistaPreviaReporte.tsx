import Link from "next/link";
import { Persona } from "@/shared/ui/elementos";
import { Etiqueta } from "@/shared/ui/elementos";
import { Tabla } from "@/shared/ui/tabla";
import { TarjetaSimple } from "@/shared/ui/tarjeta";
import { formatoFecha, formatoFechaHora } from "@/shared/fechas/fechas";
import { ETIQUETA_TIPO_PLURAL, TIPOS_ACTIVIDAD } from "@/modules/expediente/consulta-actividades";
import { GRUPO_TODOS, TIPOS_REPORTE } from "./reporte.schema";
import type { DatosReporte } from "./reporte.service";

export const FILAS_POR_PAGINA = 25;

/** Vista previa: resumen y detalle del mismo conjunto que se descarga. */
export function VistaPreviaReporte({
  datos,
  pagina,
  hrefPagina,
}: {
  datos: DatosReporte;
  pagina: number;
  hrefPagina: (n: number) => string;
}) {
  const { filtros, resumen, detalle } = datos;
  const paginas = Math.max(1, Math.ceil(detalle.length / FILAS_POR_PAGINA));
  const actual = Math.min(Math.max(1, pagina), paginas);
  const filas = detalle.slice((actual - 1) * FILAS_POR_PAGINA, actual * FILAS_POR_PAGINA);
  const alcance =
    filtros.grupo === GRUPO_TODOS ? "Todos mis grupos" : `Grupo ${filtros.grupos.map((g) => g.etiqueta).join(", ")}`;

  return (
    <TarjetaSimple
      titulo={TIPOS_REPORTE[filtros.tipo].etiqueta}
      subtitulo={`${alcance} · ${formatoFecha(filtros.desde)} – ${formatoFecha(filtros.hasta)}`}
      accion={<Etiqueta tono="green">Vista previa</Etiqueta>}
      aria-label="Vista previa del reporte"
    >
      <Tabla
        columnas={[
          { titulo: "Actividad", celda: (f) => f.nombre },
          { titulo: "Cantidad", celda: (f) => f.cantidad },
        ]}
        filas={[
          ...TIPOS_ACTIVIDAD.map((t) => ({ nombre: ETIQUETA_TIPO_PLURAL[t], cantidad: resumen[t] })),
          { nombre: "Total de actividades", cantidad: resumen.total },
        ]}
        clave={(f) => f.nombre}
      />
      <div className="mt-4">
        <Tabla
          columnas={[
            { titulo: "Alumno", celda: (f) => <Persona nombre={f.nombreAlumno} /> },
            { titulo: "Matrícula", celda: (f) => f.matricula },
            { titulo: "Grupo", celda: (f) => f.grupo },
            { titulo: "Actividad", celda: (f) => f.actividad },
            { titulo: "Fecha", celda: (f) => formatoFecha(f.fecha) },
          ]}
          filas={filas}
          clave={(f) => f.tipo + f.id}
          vacio="No hay actividades en el rango seleccionado."
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
        <span>Generado el {formatoFechaHora(datos.generadoEn)}. La descarga se arma con los datos al momento de generarla.</span>
        {paginas > 1 ? (
          <span className="flex items-center gap-3">
            {actual > 1 ? (
              <Link className="font-bold text-brand hover:underline" href={hrefPagina(actual - 1)} scroll={false}>
                Anterior
              </Link>
            ) : null}
            Página {actual} de {paginas}
            {actual < paginas ? (
              <Link className="font-bold text-brand hover:underline" href={hrefPagina(actual + 1)} scroll={false}>
                Siguiente
              </Link>
            ) : null}
          </span>
        ) : null}
      </div>
    </TarjetaSimple>
  );
}
