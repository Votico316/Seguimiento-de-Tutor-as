import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requerirTutor } from "@/modules/acceso/acceso.service";
import { esUuid } from "@/modules/alumnos/alumno.repository";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { VistaExpedientes } from "@/modules/expediente/VistaExpedientes";
import { aParams } from "@/shared/datos/parametros";

export const metadata: Metadata = { title: "Expediente" };

export default async function PaginaExpediente({ params, searchParams }: PageProps<"/expedientes/[alumnoId]">) {
  const { alumnoId } = await params;
  if (!esUuid(alumnoId)) notFound();
  const tutor = await requerirTutor();
  const ambito = await obtenerAmbito(tutor);
  return <VistaExpedientes tutor={tutor} ambito={ambito} alumnoId={alumnoId} params={aParams(await searchParams)} />;
}
