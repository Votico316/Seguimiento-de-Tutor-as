import Link from "next/link";
import { Search } from "lucide-react";
import type { AlumnoPeriodoResumen } from "@/modules/alumnos/alumno.types";
import { cn } from "@/shared/ui/cn";
import { Campo, Entrada } from "@/shared/ui/campos";
import { Avatar } from "@/shared/ui/elementos";
import { Tarjeta } from "@/shared/ui/tarjeta";

/** HU-07: buscador y lista de alumnos asignados al tutor. */
export function ListaAlumnos({
  alumnos,
  seleccionado,
  buscar,
  titulo,
}: {
  alumnos: AlumnoPeriodoResumen[];
  seleccionado?: string;
  buscar?: string;
  titulo: string;
}) {
  const sufijo = buscar ? `?buscar=${encodeURIComponent(buscar)}` : "";
  return (
    <Tarjeta className="p-5" aria-label="Alumnos tutorados">
      <h2 className="mb-3.5">{titulo}</h2>
      <form method="get" action="/expedientes" role="search">
        <Campo etiqueta="Buscar por nombre o matrícula" htmlFor="buscar">
          <div className="flex gap-2">
            <Entrada id="buscar" name="buscar" type="search" placeholder="Buscar alumno" defaultValue={buscar} />
            <button type="submit" className="grid min-h-[41px] place-items-center rounded-[9px] border border-field px-3 hover:bg-lav" aria-label="Buscar">
              <Search className="size-[17px]" />
            </button>
          </div>
        </Campo>
      </form>
      <div className="mt-3">
        {alumnos.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted">{buscar ? "Sin coincidencias en tus grupos." : "No hay alumnos inscritos en este grupo."}</p>
        ) : (
          alumnos.map((a) => {
            const activo = a.alumnoId === seleccionado;
            return (
              <Link
                key={a.alumnoPeriodoId}
                href={`/expedientes/${a.alumnoId}${sufijo}`}
                aria-current={activo ? "true" : undefined}
                className={cn(
                  "mt-1 flex w-full items-center gap-2 rounded-lg border border-transparent p-2 text-left hover:border-[#dbe1fd] hover:bg-[#eef0ff]",
                  activo && "border-[#dbe1fd] bg-[#eef0ff]",
                )}
              >
                <Avatar nombre={a.nombreCompleto} className="size-9" />
                <span className="min-w-0">
                  <b className="block truncate text-[12px]">{a.nombreCompleto}</b>
                  <small className="block text-[12px] text-muted">
                    {a.matricula} · {a.grupo}
                  </small>
                </span>
              </Link>
            );
          })
        )}
      </div>
    </Tarjeta>
  );
}
