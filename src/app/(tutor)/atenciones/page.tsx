import type { Metadata } from "next";
import { AtencionForm } from "@/modules/atenciones/AtencionForm";
import { ContextoGrupo } from "@/modules/alumnos/ContextoGrupo";
import { prepararCaptura } from "@/modules/alumnos/captura";
import { DosColumnas, Encabezado } from "@/shared/ui/elementos";
import { horaActualInstitucional, hoyInstitucional } from "@/shared/fechas/fechas";

export const metadata: Metadata = { title: "Atenciones" };

export default async function PaginaAtenciones({ searchParams }: PageProps<"/atenciones">) {
  const { opciones, seleccion, contexto } = await prepararCaptura(await searchParams);
  return (
    <>
      <Encabezado titulo="Atenciones individuales" descripcion="Registra la atención, las notas y los acuerdos con el alumno." />
      <DosColumnas
        principal={
          <AtencionForm
            key={seleccion?.alumnoPeriodoId ?? "vacio"}
            opciones={opciones}
            alumnoPeriodoId={seleccion?.alumnoPeriodoId ?? ""}
                        hoy={hoyInstitucional()}
            ahora={horaActualInstitucional()}
          />
        }
        lateral={<ContextoGrupo {...contexto} />}
      />
    </>
  );
}
