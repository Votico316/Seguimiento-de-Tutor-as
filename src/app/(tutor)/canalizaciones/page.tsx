import type { Metadata } from "next";
import { ContextoGrupo } from "@/modules/alumnos/ContextoGrupo";
import { prepararCaptura } from "@/modules/alumnos/captura";
import { CanalizacionForm } from "@/modules/canalizaciones/CanalizacionForm";
import { DescargasCanalizacion } from "@/modules/canalizaciones/DescargasCanalizacion";
import { listarCanalizaciones, listarServicios } from "@/modules/canalizaciones/canalizacion.service";
import { etiquetaEstado } from "@/modules/canalizaciones/canalizacion.schema";
import { DosColumnas, Encabezado, Etiqueta } from "@/shared/ui/elementos";
import { Tabla } from "@/shared/ui/tabla";
import { TarjetaSimple } from "@/shared/ui/tarjeta";
import { formatoFecha, hoyInstitucional } from "@/shared/fechas/fechas";

export const metadata: Metadata = { title: "Canalizaciones" };

export default async function PaginaCanalizaciones({ searchParams }: PageProps<"/canalizaciones">) {
  const params = await searchParams;
  const { tutor, opciones, seleccion, contexto } = await prepararCaptura(params);
  const [servicios, pagina] = await Promise.all([
    listarServicios(tutor.supabase),
    seleccion ? listarCanalizaciones(tutor, [seleccion.alumnoPeriodoId]) : Promise.resolve({ items: [], siguienteCursor: null }),
  ]);
  const guardada = typeof params.guardada === "string" ? pagina.items.find((c) => c.id === params.guardada) : undefined;
  const reciente = guardada ?? pagina.items[0];

  return (
    <>
      <Encabezado titulo="Canalizaciones" descripcion="Registra la solicitud y consulta el estado de la canalización." />
      <DosColumnas
        principal={
          <>
            <CanalizacionForm
              key={seleccion?.alumnoPeriodoId ?? "vacio"}
              opciones={opciones}
              alumnoPeriodoId={seleccion?.alumnoPeriodoId ?? ""}
              hoy={hoyInstitucional()}
              tutor={tutor.nombre}
              servicios={servicios}
            />
            {seleccion ? (
              <TarjetaSimple titulo={`Canalizaciones de ${seleccion.nombreCompleto}`}>
                <Tabla
                  columnas={[
                    { titulo: "Fecha", celda: (c) => formatoFecha(c.fecha) },
                    { titulo: "Servicio", celda: (c) => c.servicioNombre },
                    { titulo: "Estado", celda: (c) => <Etiqueta tono="amber">{etiquetaEstado(c.estado)}</Etiqueta> },
                    { titulo: "Motivo", celda: (c) => <span className="block max-w-[280px] truncate">{c.motivo}</span> },
                    { titulo: "Formato", celda: (c) => <DescargasCanalizacion id={c.id} compacto /> },
                  ]}
                  filas={pagina.items}
                  clave={(c) => c.id}
                  vacio="Este alumno no tiene canalizaciones registradas."
                />
              </TarjetaSimple>
            ) : null}
          </>
        }
        lateral={
          <>
            <TarjetaSimple titulo="Formato de canalización">
              {reciente ? (
                <>
                  <p className="mt-1.5 mb-[13px] text-sm text-muted">
                    {guardada ? "Canalización recién guardada" : "Última canalización"}: {reciente.servicioNombre},{" "}
                    {formatoFecha(reciente.fecha)}.
                  </p>
                  <DescargasCanalizacion id={reciente.id} />
                </>
              ) : (
                <p className="mt-1.5 text-sm text-muted">
                  Guarda la canalización para descargar el formato oficial en PDF o Word.
                </p>
              )}
            </TarjetaSimple>
            <ContextoGrupo {...contexto} />
          </>
        }
      />
    </>
  );
}
