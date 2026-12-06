import type { Metadata } from "next";
import { Download, FileText } from "lucide-react";
import { requerirTutor } from "@/modules/acceso/acceso.service";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { FiltrosReporte, type OpcionPeriodo } from "@/modules/reportes/FiltrosReporte";
import { previsualizar, resolverFiltros } from "@/modules/reportes/reporte.service";
import { VistaPreviaReporte } from "@/modules/reportes/VistaPreviaReporte";
import { aParams } from "@/shared/datos/parametros";
import { BotonDescarga } from "@/shared/ui/boton";
import { Aviso, DosColumnas, Encabezado } from "@/shared/ui/elementos";
import { TarjetaSimple } from "@/shared/ui/tarjeta";

export const metadata: Metadata = { title: "Reportes" };

export default async function PaginaReportes({ searchParams }: PageProps<"/reportes">) {
  const tutor = await requerirTutor();
  const ambito = await obtenerAmbito(tutor);
  const params = aParams(await searchParams);
  const { filtros, errores } = resolverFiltros(ambito, params);
  const datos = filtros ? await previsualizar(tutor, filtros) : null;

  const periodos: OpcionPeriodo[] = ambito.periodos.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    inicio: p.inicio,
    fin: p.fin,
    grupos: ambito.todosLosGrupos.filter((g) => g.periodoId === p.id).map((g) => ({ id: g.id, etiqueta: g.etiqueta })),
  }));

  const consulta = filtros
    ? new URLSearchParams({ tipo: filtros.tipo, periodo: filtros.periodo.id, grupo: filtros.grupo, desde: filtros.desde, hasta: filtros.hasta })
    : null;
  const hrefPagina = (n: number) => `/reportes?${consulta}&pagina=${n}`;

  return (
    <>
      <Encabezado titulo="Reportes de tutoría" descripcion="Selecciona el tipo de reporte y revisa la vista previa del periodo." />
      <DosColumnas
        principal={
          <>
            <FiltrosReporte
              key={consulta?.toString() ?? "sin-filtros"}
              periodos={periodos}
              errores={errores}
              valores={{
                tipo: filtros?.tipo ?? "resumen",
                periodo: filtros?.periodo.id ?? params.periodo ?? ambito.periodo?.id ?? "",
                grupo: filtros?.grupo ?? params.grupo ?? "todos",
                desde: filtros?.desde ?? params.desde ?? "",
                hasta: filtros?.hasta ?? params.hasta ?? "",
              }}
            />
            {datos ? (
              <VistaPreviaReporte datos={datos} pagina={Number(params.pagina) || 1} hrefPagina={hrefPagina} />
            ) : Object.keys(errores).length ? (
              <Aviso tono="error">Revisa los filtros del reporte.</Aviso>
            ) : (
              <Aviso>No tienes grupos asignados para generar reportes.</Aviso>
            )}
          </>
        }
        lateral={
          <TarjetaSimple titulo="Exportar reporte">
            <p className="mt-1.5 mb-[13px] text-sm text-muted">
              Formatos disponibles para el reporte del periodo, con el diseño institucional.
            </p>
            {consulta ? (
              <div className="grid gap-[9px]">
                <BotonDescarga href={`/api/reportes/documento?${consulta}&formato=pdf`} variante="secundario">
                  <Download aria-hidden="true" />
                  Descargar PDF
                </BotonDescarga>
                <BotonDescarga href={`/api/reportes/documento?${consulta}&formato=docx`} variante="secundario">
                  <FileText aria-hidden="true" />
                  Exportar a Word
                </BotonDescarga>
              </div>
            ) : null}
          </TarjetaSimple>
        }
      />
    </>
  );
}
