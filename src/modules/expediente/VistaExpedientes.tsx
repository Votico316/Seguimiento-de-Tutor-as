import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { buscarAlumnosAsignados } from "@/modules/alumnos/alumno.service";
import type { Ambito } from "@/modules/alumnos/ambito.service";
import { cn } from "@/shared/ui/cn";
import { Encabezado } from "@/shared/ui/elementos";
import { Tarjeta } from "@/shared/ui/tarjeta";
import { nombreCortoPeriodo } from "@/shared/fechas/fechas";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { ContenidoExpediente } from "./ContenidoExpediente";
import { obtenerExpediente } from "./expediente.service";
import { ListaAlumnos } from "./ListaAlumnos";
import { esPestana, PestanasExpediente, type Pestana } from "./PestanasExpediente";

type Params = Record<string, string | undefined>;

/** HU-07: lista de alumnos y expediente del alumno seleccionado en una vista. */
export async function VistaExpedientes({
  tutor,
  ambito,
  alumnoId,
  params,
}: {
  tutor: TutorActual;
  ambito: Ambito;
  alumnoId?: string;
  params: Params;
}) {
  const buscar = params.buscar?.trim() || undefined;
  const { items } = await buscarAlumnosAsignados(tutor, ambito, { q: buscar, todosMisGrupos: !!buscar });
  const idSeleccionado = alumnoId ?? items[0]?.alumnoId;
  const exp = idSeleccionado
    ? await obtenerExpediente(tutor, idSeleccionado, { periodoId: params.periodo, periodoActivoId: ambito.periodo?.id }).catch(
        (e: unknown) => {
          if (e instanceof ErrorAplicacion && e.codigo === "NO_ENCONTRADO") notFound();
          throw e;
        },
      )
    : null;
  const pestana: Pestana = esPestana(params.tab) ? params.tab : "ficha";

  const href = (extra: Params) => {
    const p: Params = { buscar, periodo: params.periodo, tab: pestana, ...extra };
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]);
    return `/expedientes/${idSeleccionado}?${q}`;
  };

  return (
    <>
      <Encabezado titulo="Expedientes de tutoría" descripcion="Consulta la ficha y el historial de tus alumnos tutorados." />
      <div className="grid items-start gap-[19px] grid-cols-[minmax(280px,345px)_minmax(0,1fr)] max-[1010px]:grid-cols-1">
        <ListaAlumnos
          alumnos={items}
          seleccionado={idSeleccionado}
          buscar={buscar}
          titulo={buscar ? "Resultados en tus grupos" : `Alumnos del grupo ${ambito.grupo?.etiqueta ?? ""}`}
        />
        <Tarjeta aria-label="Detalle del expediente">
          {exp ? (
            <>
              {exp.inscripciones.length > 1 ? (
                <div className="flex flex-wrap items-center gap-2 px-[19px] pt-4 text-[13px] font-bold">
                  Periodo:
                  {exp.inscripciones.map((i) => (
                    <Link
                      key={i.alumnoPeriodoId}
                      href={href({ periodo: i.periodoId, cursor: undefined })}
                      className={cn(
                        "rounded-full border border-line px-2.5 py-1",
                        i.alumnoPeriodoId === exp.inscripcion.alumnoPeriodoId && "border-brand bg-lav text-brand",
                      )}
                    >
                      {nombreCortoPeriodo(i.periodo.nombre)}
                    </Link>
                  ))}
                </div>
              ) : null}
              <PestanasExpediente activa={pestana} href={(t) => href({ tab: t, cursor: undefined, desde: undefined, hasta: undefined, q: undefined })} />
              <div className="p-[19px]">
                <ContenidoExpediente tutor={tutor} exp={exp} pestana={pestana} params={params} href={href} vigente={exp.inscripcion.periodoId === ambito.periodo?.id} />
              </div>
            </>
          ) : (
            <p className="p-[19px] text-sm text-muted">Selecciona un alumno para ver su expediente.</p>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
