import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2, FolderOpen, GraduationCap, ListChecks, UsersRound } from "lucide-react";
import { requerirTutor } from "@/modules/acceso/acceso.service";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { ETIQUETA_TIPO } from "@/modules/expediente/consulta-actividades";
import { AgendaGrupo } from "@/modules/inicio/AgendaGrupo";
import { obtenerPanel } from "@/modules/inicio/inicio.service";
import { aParams } from "@/shared/datos/parametros";
import { formatoFecha } from "@/shared/fechas/fechas";
import { BotonEnlace } from "@/shared/ui/boton";
import { Etiqueta, Marca, Persona, type Tono } from "@/shared/ui/elementos";
import { RUTAS } from "@/shared/ui/plantilla/rutas";
import { Tabla } from "@/shared/ui/tabla";
import { CabeceraTarjeta, Tarjeta, TarjetaSimple } from "@/shared/ui/tarjeta";

export const metadata: Metadata = { title: "Inicio" };

const ACCIONES: [string, keyof typeof RUTAS, Tono][] = [
  ["Editar una ficha", "fichas", ""],
  ["Registrar atención", "atenciones", "teal"],
  ["Consultar expediente", "expedientes", "orange"],
];

export default async function Inicio({ searchParams }: PageProps<"/inicio">) {
  const tutor = await requerirTutor();
  const ambito = await obtenerAmbito(tutor);
  const params = aParams(await searchParams);
  const panel = await obtenerPanel(tutor, ambito, { mes: params.mes, dia: params.dia });
  const nombre = tutor.nombre.trim().split(/\s+/)[0] ?? "";

  const estadisticas: [number, string, typeof UsersRound, Tono][] = [
    [panel.alumnos, "Alumnos tutorados", UsersRound, ""],
    [panel.fichas, "Fichas registradas", FileCheck2, "teal"],
    [panel.seguimientos, "Seguimientos registrados", ListChecks, "orange"],
  ];

  return (
    <>
      <section className="hero">
        <div className="z-[1]">
          <h1 tabIndex={-1}>Hola, {nombre}</h1>
          <p className="mt-2 mb-4 text-[#dfe4ff]">
            {ambito.grupo
              ? `Consulta la actividad y el seguimiento de tu grupo ${ambito.grupo.etiqueta}.`
              : "Aún no tienes grupos asignados en este periodo."}
          </p>
          <BotonEnlace variante="claro" href="/expedientes">
            <FolderOpen aria-hidden="true" />
            Ver expedientes
          </BotonEnlace>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit" />
          <div className="orbit two" />
          <div className="orbit three" />
          <div className="spark" />
          <div className="spark b" />
          <div className="hero-symbol">
            <GraduationCap />
          </div>
        </div>
      </section>

      <div className="my-[19px] grid grid-cols-3 gap-4 max-[760px]:my-[13px] max-[760px]:gap-[7px]">
        {estadisticas.map(([n, etiqueta, icono, tono]) => (
          <article
            key={etiqueta}
            className="flex min-w-0 items-center gap-[13px] rounded-[var(--radius-card)] border border-line bg-white px-[18px] py-[17px] shadow-[0_4px_11px_#2a426005] max-[760px]:flex-col max-[760px]:items-start max-[760px]:gap-1.5 max-[760px]:p-[9px]"
          >
            <Marca icono={icono} tono={tono} />
            <div>
              <b className="block text-[27px] leading-[1.07] tracking-[-0.8px] max-[760px]:text-[22px]">{n}</b>
              <p className="mt-1 text-[13px] font-semibold text-muted max-[760px]:text-[11px]">{etiqueta}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="grid items-start gap-[19px] grid-cols-[minmax(0,1fr)_307px] max-[1010px]:grid-cols-1">
        <div className="grid min-w-0 gap-[17px]">
          <TarjetaSimple titulo="Acciones rápidas">
            <div className="grid grid-cols-3 gap-[9px] max-[760px]:grid-cols-1">
              {ACCIONES.map(([etiqueta, ruta, tono]) => (
                <Link
                  key={ruta}
                  href={RUTAS[ruta].href}
                  className="flex min-h-[63px] min-w-0 items-center gap-[9px] rounded-[11px] border border-[#e5eaf4] px-2 py-[9px] text-[13px] leading-[1.22] font-bold hover:border-[#c5cef8] hover:bg-[#f6f7ff]"
                >
                  <Marca icono={RUTAS[ruta].icono} tono={tono} mini />
                  <span className="min-w-0">{etiqueta}</span>
                </Link>
              ))}
            </div>
          </TarjetaSimple>
          <Tarjeta>
            <CabeceraTarjeta
              className="mb-0 px-5 pt-5 pb-3.5"
              titulo="Actividad reciente"
              accion={
                <Link href="/reportes" className="text-[13px] font-bold text-brand hover:underline">
                  Ver reportes
                </Link>
              }
            />
            <Tabla
              enTarjeta
              columnas={[
                { titulo: "Alumno", celda: (a) => <Persona nombre={a.alumno?.nombreCompleto ?? "Alumno"} /> },
                { titulo: "Actividad", celda: (a) => ETIQUETA_TIPO[a.tipo] },
                { titulo: "Fecha", celda: (a) => formatoFecha(a.fecha) },
                { titulo: "Estado", celda: () => <Etiqueta tono="green">Registrada</Etiqueta> },
              ]}
              filas={panel.recientes}
              clave={(a) => a.tipo + a.id}
              vacio="Aún no hay actividades registradas en este grupo."
            />
          </Tarjeta>
        </div>
        <aside className="grid min-w-0 gap-[17px]">
          <AgendaGrupo panel={panel} />
        </aside>
      </div>
    </>
  );
}
