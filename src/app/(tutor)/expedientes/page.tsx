import type { Metadata } from "next";
import { requerirTutor } from "@/modules/acceso/acceso.service";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { VistaExpedientes } from "@/modules/expediente/VistaExpedientes";
import { aParams } from "@/shared/datos/parametros";

export const metadata: Metadata = { title: "Expedientes" };

export default async function PaginaExpedientes({ searchParams }: PageProps<"/expedientes">) {
  const tutor = await requerirTutor();
  const ambito = await obtenerAmbito(tutor);
  return <VistaExpedientes tutor={tutor} ambito={ambito} params={aParams(await searchParams)} />;
}
