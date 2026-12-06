import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/modules/acceso/acceso.service";
import { FormularioAcceso } from "@/modules/acceso/FormularioAcceso";
import { Escudo } from "@/shared/ui/plantilla/escudo";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function PaginaAcceso({ searchParams }: PageProps<"/iniciar-sesion">) {
  const sesion = await obtenerSesion();
  if (sesion.estado === "ok") redirect("/inicio");
  const params = await searchParams;
  const siguiente = typeof params.siguiente === "string" ? params.siguiente : undefined;
  const noAutorizado = params.motivo === "no_autorizado";

  return (
    <main className="grid min-h-dvh grid-cols-2 bg-white max-[760px]:grid-cols-1">
      <section className="login-left flex flex-col items-start justify-center p-[clamp(38px,8vw,110px)] max-[760px]:px-[22px] max-[760px]:py-[29px]">
        <div className="mb-[30px] flex gap-[11px] max-[760px]:mb-3.5">
          <Escudo logo="itszn" className="h-[55px] w-[53px]" imgClassName="h-[45px] w-11" />
          <Escudo logo="tecnm" className="h-[55px] w-[53px]" imgClassName="h-[45px] w-11" />
        </div>
        <h1 tabIndex={-1} className="max-w-[520px] text-[clamp(37px,5vw,68px)] leading-[1.02] max-[760px]:text-4xl">
          Sistema de Tutorías
        </h1>
        <p className="mt-[17px] text-base text-[#d7e0ff] max-[760px]:text-sm">Instituto Tecnológico Superior Zacatecas Norte</p>
        <div className="orbit" />
        <div className="orbit two" />
        <div className="orbit three" />
      </section>
      <section className="grid place-items-center p-[46px] max-[760px]:px-[18px] max-[760px]:pt-[25px] max-[760px]:pb-[42px]">
        <FormularioAcceso siguiente={siguiente} noAutorizado={noAutorizado} />
      </section>
    </main>
  );
}
