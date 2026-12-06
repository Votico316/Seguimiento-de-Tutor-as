import { TarjetaSimple } from "@/shared/ui/tarjeta";
import { ListaDetalles } from "@/shared/ui/elementos";
import { nombreCortoPeriodo } from "@/shared/fechas/fechas";
import { etiquetaGrupo, nombreCarrera } from "./alumno.types";

/** Tarjeta lateral "Grupo de tutoría" del prototipo. */
export function ContextoGrupo({
  carrera,
  semestre,
  claveGrupo,
  periodo,
  tutor,
  titulo = "Grupo de tutoría",
}: {
  carrera?: string;
  semestre?: number;
  claveGrupo?: string;
  periodo?: string;
  tutor: string;
  titulo?: string;
}) {
  return (
    <TarjetaSimple titulo={titulo}>
      {carrera ? <p className="mt-1.5 mb-[13px] text-sm text-muted">{nombreCarrera(carrera)}</p> : null}
      <ListaDetalles>
        <dt>Grupo</dt>
        <dd>{semestre && claveGrupo ? etiquetaGrupo(semestre, claveGrupo) : "Sin grupo asignado"}</dd>
        <dt>Periodo académico</dt>
        <dd>{periodo ? nombreCortoPeriodo(periodo) : "—"}</dd>
        <dt>Tutor</dt>
        <dd className="!mb-0">{tutor}</dd>
      </ListaDetalles>
    </TarjetaSimple>
  );
}
