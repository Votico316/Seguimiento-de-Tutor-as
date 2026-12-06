import Link from "next/link";
import { Search } from "lucide-react";
import type { Pagina } from "@/modules/alumnos/alumno.types";
import { Boton, BotonEnlace } from "@/shared/ui/boton";
import { Campo, Entrada } from "@/shared/ui/campos";
import { Tabla } from "@/shared/ui/tabla";
import { TarjetaSimple } from "@/shared/ui/tarjeta";
import { formatoFecha } from "@/shared/fechas/fechas";
import type { FiltrosSeguimiento, SeguimientoDetalle } from "./seguimiento.schema";

/**
 * Historial cronológico de sesiones del alumno elegido, con filtros por
 * rango de fechas (ambos días incluidos) y por texto en avance y comentarios.
 */
export function HistorialSeguimientos({
  pagina,
  filtros,
  ruta,
  paramsBase,
  titulo = "Historial de sesiones",
}: {
  pagina: Pagina<SeguimientoDetalle>;
  filtros: FiltrosSeguimiento;
  ruta: string;
  paramsBase: Record<string, string>;
  titulo?: string;
}) {
  const hayFiltros = !!(filtros.desde || filtros.hasta || filtros.q);
  const conCursor = (cursor: string) => `${ruta}?${new URLSearchParams({ ...paramsBase, ...limpio(filtros), cursor })}`;
  return (
    <TarjetaSimple titulo={titulo}>
      <form method="get" action={ruta} className="mb-4 grid grid-cols-[1fr_1fr_1.4fr_auto] items-end gap-3 max-[760px]:grid-cols-1">
        {Object.entries(paramsBase).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <Campo etiqueta="Desde" htmlFor="f-desde">
          <Entrada id="f-desde" name="desde" type="date" defaultValue={filtros.desde} />
        </Campo>
        <Campo etiqueta="Hasta" htmlFor="f-hasta">
          <Entrada id="f-hasta" name="hasta" type="date" defaultValue={filtros.hasta} />
        </Campo>
        <Campo etiqueta="Buscar en avance o comentarios" htmlFor="f-q">
          <Entrada id="f-q" name="q" type="search" placeholder="Palabra clave" defaultValue={filtros.q} />
        </Campo>
        <div className="flex gap-2">
          <Boton type="submit" variante="secundario">
            <Search aria-hidden="true" />
            Filtrar
          </Boton>
          {hayFiltros ? (
            <BotonEnlace variante="texto" href={`${ruta}?${new URLSearchParams(paramsBase)}`} className="self-center">
              Limpiar
            </BotonEnlace>
          ) : null}
        </div>
      </form>
      <Tabla
        columnas={[
          { titulo: "Fecha", celda: (s) => formatoFecha(s.fecha) },
          { titulo: "Avance", celda: (s) => <span className="block max-w-[340px] whitespace-pre-wrap">{s.avance}</span> },
          { titulo: "Comentarios", celda: (s) => <span className="block max-w-[340px] whitespace-pre-wrap">{s.comentarios || "—"}</span> },
        ]}
        filas={pagina.items}
        clave={(s) => s.id}
        vacio={hayFiltros ? "No hay sesiones que coincidan con los filtros." : "Aún no hay sesiones de seguimiento registradas."}
      />
      <div className="mt-3 flex justify-end gap-3 text-sm">
        {filtros.cursor ? (
          <Link className="font-bold text-brand hover:underline" href={`${ruta}?${new URLSearchParams({ ...paramsBase, ...limpio(filtros) })}`}>
            Más recientes
          </Link>
        ) : null}
        {pagina.siguienteCursor ? (
          <Link className="font-bold text-brand hover:underline" href={conCursor(pagina.siguienteCursor)}>
            Sesiones anteriores
          </Link>
        ) : null}
      </div>
    </TarjetaSimple>
  );
}

function limpio(f: FiltrosSeguimiento): Record<string, string> {
  const r: Record<string, string> = {};
  if (f.desde) r.desde = f.desde;
  if (f.hasta) r.hasta = f.hasta;
  if (f.q) r.q = f.q;
  return r;
}
