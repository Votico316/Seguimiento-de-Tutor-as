import { requerirTutor } from "@/modules/acceso/acceso.service";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { nombreCortoPeriodo } from "@/shared/fechas/fechas";
import { ProveedorAvisos } from "@/shared/ui/aviso-flotante";
import { MarcoTutor } from "@/shared/ui/plantilla/marco-tutor";

export const dynamic = "force-dynamic";

export default async function LayoutTutor({ children }: { children: React.ReactNode }) {
  const tutor = await requerirTutor();
  const ambito = await obtenerAmbito(tutor);
  const variasCarreras = new Set(ambito.grupos.map((g) => g.carrera)).size > 1;

  return (
    <ProveedorAvisos>
      <MarcoTutor
        datos={{
          tutor: { nombre: tutor.nombre, correo: tutor.correo },
          // El periodo no se elige: es el actual según la fecha de hoy.
          periodos: ambito.periodo ? [{ id: ambito.periodo.id, etiqueta: nombreCortoPeriodo(ambito.periodo.nombre) }] : [],
          periodoId: ambito.periodo?.id ?? null,
          grupos: ambito.grupos.map((g) => ({
            id: g.id,
            etiqueta: variasCarreras ? `${g.carrera} ${g.etiqueta}` : g.etiqueta,
          })),
          grupoId: ambito.grupo?.id ?? null,
        }}
      >
        {children}
      </MarcoTutor>
    </ProveedorAvisos>
  );
}
