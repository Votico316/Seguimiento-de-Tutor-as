import type { Metadata } from "next";
import { ContextoGrupo } from "@/modules/alumnos/ContextoGrupo";
import { prepararCaptura } from "@/modules/alumnos/captura";
import { EntrevistaForm } from "@/modules/entrevistas/EntrevistaForm";
import { BotonDescarga } from "@/shared/ui/boton";
import { DosColumnas, Encabezado } from "@/shared/ui/elementos";
import { TarjetaSimple } from "@/shared/ui/tarjeta";
import { hoyInstitucional } from "@/shared/fechas/fechas";
import { FileText } from "lucide-react";

export const metadata: Metadata = { title: "Entrevistas" };

export default async function PaginaEntrevistas({ searchParams }: PageProps<"/entrevistas">) {
  const { opciones, seleccion, contexto, tutor } = await prepararCaptura(await searchParams);
  return (
    <>
      <Encabezado
        titulo="Entrevista individual"
        descripcion="Registra las respuestas, las observaciones y el diagnóstico inicial de la sesión."
      />
      <DosColumnas
        principal={
          <EntrevistaForm
            key={seleccion?.alumnoPeriodoId ?? "vacio"}
            opciones={opciones}
            alumnoPeriodoId={seleccion?.alumnoPeriodoId ?? ""}
            hoy={hoyInstitucional()}
            tutor={tutor.nombre}
          />
        }
        lateral={
          <>
            <ContextoGrupo {...contexto} />
            <TarjetaSimple titulo="Formato de entrevista">
              <p className="mt-1.5 mb-[13px] text-sm text-muted">
                Preguntas guía del formato oficial para el diagnóstico inicial.
              </p>
              <BotonDescarga href="/formatos/AWGST_Entrevista_Individual_HU03.docx" variante="secundario" download>
                <FileText aria-hidden="true" />
                Descargar formato
              </BotonDescarga>
            </TarjetaSimple>
          </>
        }
      />
    </>
  );
}
