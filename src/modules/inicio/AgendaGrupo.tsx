import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ETIQUETA_TIPO, type TipoActividad } from "@/modules/expediente/consulta-actividades";
import { botonVariantes } from "@/shared/ui/boton";
import { cn } from "@/shared/ui/cn";
import { TarjetaSimple } from "@/shared/ui/tarjeta";
import { desplazarMes, MESES, MESES_LARGOS } from "@/shared/fechas/fechas";
import type { Panel } from "./inicio.service";

const TONO_FECHA: Record<TipoActividad, string> = {
  entrevista: "bg-[#edf0ff] text-[#3845a1]",
  atencion: "bg-[#fff0e2] text-[#915121]",
  seguimiento: "bg-[#e5f6ee] text-[#1b7457]",
  canalizacion: "bg-[#f9eafa] text-[#884087]",
};

/** Agenda del grupo: calendario mensual con los días que tienen actividades registradas. */
export function AgendaGrupo({ panel }: { panel: Panel }) {
  const [a, m] = panel.mes.split("-").map(Number);
  const nombreMes = MESES_LARGOS[m - 1];
  const desfase = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const anterior = desplazarMes(panel.mes, -1);
  const siguiente = desplazarMes(panel.mes, 1);
  const control = cn(botonVariantes({ variante: "icono" }), "min-h-[26px] p-1 [&_svg]:size-4");

  return (
    <TarjetaSimple titulo="Agenda del grupo">
      <div className="mb-[7px] flex items-center justify-between text-sm font-bold">
        <span>
          {nombreMes} {a}
        </span>
        <span className="flex gap-[5px]">
          <Link href={`/inicio?mes=${anterior}`} className={control} aria-label={`${MESES_LARGOS[Number(anterior.slice(5)) - 1]} ${anterior.slice(0, 4)}`} scroll={false}>
            <ChevronLeft aria-hidden="true" />
          </Link>
          <Link href={`/inicio?mes=${siguiente}`} className={control} aria-label={`${MESES_LARGOS[Number(siguiente.slice(5)) - 1]} ${siguiente.slice(0, 4)}`} scroll={false}>
            <ChevronRight aria-hidden="true" />
          </Link>
        </span>
      </div>
      <div className="grid grid-cols-7 items-center gap-0.5 text-center" aria-label={`${nombreMes} ${a}`}>
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <span key={i} className="mb-[3px] text-[11px] font-bold text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: desfase }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: dias }, (_, i) => {
          const fecha = `${panel.mes}-${String(i + 1).padStart(2, "0")}`;
          const evento = panel.diasConActividad.has(fecha);
          const activo = fecha === panel.dia;
          return (
            <Link
              key={fecha}
              href={`/inicio?mes=${panel.mes}&dia=${fecha}`}
              scroll={false}
              aria-label={`${i + 1} de ${nombreMes.toLowerCase()}${evento ? ", con actividades" : ""}`}
              aria-current={activo ? "date" : undefined}
              className={cn(
                "grid h-[27px] place-items-center rounded-[7px] text-[12px] hover:bg-brand hover:text-white",
                evento && "bg-[#f0f1fd] font-extrabold text-brand",
                activo && "bg-brand text-white",
              )}
            >
              {i + 1}
            </Link>
          );
        })}
      </div>
      <div className="mt-[15px] border-t border-line pt-[13px]">
        <h3 className="mb-[5px]">
          {panel.dia ? `Actividades del ${Number(panel.dia.slice(8))} de ${MESES_LARGOS[Number(panel.dia.slice(5, 7)) - 1].toLowerCase()}` : "Actividades del día"}
        </h3>
        {panel.delDia.length === 0 ? (
          <p className="text-[13px] text-muted">{panel.dia ? "No hay actividades registradas este día." : "Selecciona un día del calendario."}</p>
        ) : (
          panel.delDia.map((act) => (
            <div key={act.tipo + act.id} className="flex items-center gap-2.5 py-[7px] last:pb-0">
              <div className={cn("grid h-[37px] w-[41px] flex-none place-content-center rounded-[9px] text-center text-[15px] leading-none font-extrabold", TONO_FECHA[act.tipo])}>
                {Number(act.fecha.slice(8))}
                <span className="mt-[3px] text-[9px] uppercase">{MESES[Number(act.fecha.slice(5, 7)) - 1]}</span>
              </div>
              <div className="min-w-0">
                <b className="block text-[13px]">{ETIQUETA_TIPO[act.tipo]}</b>
                <small className="block truncate text-[11px] text-muted">{act.alumno?.nombreCompleto ?? "Alumno"}</small>
              </div>
            </div>
          ))
        )}
      </div>
    </TarjetaSimple>
  );
}
