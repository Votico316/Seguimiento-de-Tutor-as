"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, ChevronRight, LogOut, Menu } from "lucide-react";
import { cerrarSesion } from "@/modules/acceso/acceso.actions";
import { cambiarAmbito } from "@/modules/alumnos/ambito.actions";
import { cn } from "../cn";
import { Avatar } from "../elementos";
import { Escudo } from "./escudo";
import { RUTAS, SECCIONES, rutaActual } from "./rutas";

type Opcion = { id: string; etiqueta: string };

export type DatosMarco = {
  tutor: { nombre: string; correo: string };
  periodos: Opcion[];
  periodoId: string | null;
  grupos: Opcion[];
  grupoId: string | null;
};

export function MarcoTutor({ datos, children }: { datos: DatosMarco; children: ReactNode }) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const actual = rutaActual(pathname);

  useEffect(() => {
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, []);

  return (
    <div className="grid min-h-screen grid-cols-[232px_minmax(0,1fr)] max-[1200px]:grid-cols-[215px_minmax(0,1fr)] max-[760px]:block">
      {abierto ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-[4] hidden border-0 bg-[#15204175] max-[760px]:block"
          onClick={() => setAbierto(false)}
        />
      ) : null}
      <aside
        id="navegacion"
        className={cn(
          "sticky top-0 z-[5] flex h-dvh flex-col overflow-auto bg-dark px-4 pb-[17px] text-[#e3e9fc]",
          "max-[760px]:fixed max-[760px]:inset-y-0 max-[760px]:left-0 max-[760px]:w-[239px] max-[760px]:transition-transform",
          abierto ? "max-[760px]:translate-x-0" : "max-[760px]:invisible max-[760px]:-translate-x-full",
        )}
      >
        <Link href="/inicio" className="mb-[18px] flex items-center gap-[11px] border-b border-white/10 px-1 pt-[25px] pb-[23px]" onClick={() => setAbierto(false)}>
          <Escudo logo="itszn" />
          <span>
            <strong className="block text-[19px] leading-[1.15] tracking-[-0.6px] text-white">AWGST</strong>
            <small className="mt-[3px] block text-[12px] text-[#afbbe1]">Sistema de Tutorías</small>
          </span>
        </Link>
        <nav aria-label="Navegación principal">
          {SECCIONES.map((s, i) => (
            <div key={i}>
              {s.titulo ? (
                <p className="mx-[11px] mt-5 mb-2 text-[11px] font-bold tracking-[1.3px] text-[#a8b5db] uppercase">{s.titulo}</p>
              ) : null}
              {s.rutas.map((clave) => {
                const r = RUTAS[clave];
                const activa = actual.href === r.href;
                const Icono = r.icono;
                return (
                  <Link
                    key={clave}
                    href={r.href}
                    aria-current={activa ? "page" : undefined}
                    onClick={() => setAbierto(false)}
                    className={cn(
                      "mb-[3px] flex h-[43px] items-center gap-[11px] rounded-[9px] border border-transparent px-[11px] text-sm font-semibold tracking-[-0.12px] hover:bg-white/[0.07]",
                      activa && "border-[#495b98] bg-nav-active text-white",
                    )}
                  >
                    <Icono className={cn("size-[18px]", activa ? "text-[#dce6ff]" : "text-[#a8b8e8]")} aria-hidden="true" />
                    {r.titulo}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="mt-auto pt-[19px]">
          <div className="flex items-center gap-2.5 border-t border-white/10 px-1 pt-[15px] text-[12px] leading-[1.35] text-[#ccd7f7]">
            <Escudo logo="tecnm" className="size-9 rounded-[7px]" imgClassName="h-7 w-[27px]" />
            <span>Instituto Tecnológico Superior Zacatecas Norte</span>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex h-[73px] items-center justify-between gap-4 border-b border-line bg-white px-[34px] max-[1200px]:px-6 max-[760px]:h-[63px] max-[760px]:gap-2 max-[760px]:px-3.5">
          <button
            type="button"
            className="hidden min-h-[34px] rounded-[9px] border border-line p-1.5 max-[760px]:inline-flex"
            aria-label="Abrir menú"
            aria-controls="navegacion"
            aria-expanded={abierto}
            onClick={() => setAbierto((v) => !v)}
          >
            <Menu className="size-[19px]" />
          </button>
          <div className="flex items-center gap-2.5 whitespace-nowrap text-sm text-muted max-[760px]:flex-1">
            <span className="max-[760px]:hidden">Tutorías</span>
            <ChevronRight className="size-3.5 text-[#7987a0] max-[760px]:hidden" aria-hidden="true" />
            <strong className="font-bold text-ink max-[760px]:text-[13px] max-[760px]:whitespace-normal">{actual.titulo}</strong>
          </div>
          <div className="flex items-center gap-4 max-[760px]:gap-[7px]">
            <SelectorAmbito nombre="grupoId" etiqueta="Grupo" opciones={datos.grupos} valor={datos.grupoId} />
            <SelectorAmbito nombre="periodoId" opciones={datos.periodos} valor={datos.periodoId} periodo />
            <MenuPerfil tutor={datos.tutor} />
          </div>
        </header>
        <main id="contenido" className="mx-auto max-w-[1550px] px-[34px] pt-[27px] pb-10 max-[1200px]:px-6 max-[760px]:px-3.5 max-[760px]:pt-[17px] max-[760px]:pb-8">
          {children}
        </main>
      </div>
    </div>
  );
}

function SelectorAmbito({
  nombre,
  etiqueta,
  opciones,
  valor,
  periodo,
}: {
  nombre: "grupoId" | "periodoId";
  etiqueta?: string;
  opciones: Opcion[];
  valor: string | null;
  periodo?: boolean;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  if (opciones.length === 0) return null;
  const actual = opciones.find((o) => o.id === valor) ?? opciones[0];

  if (periodo && opciones.length === 1) {
    return (
      <div className="inline-flex items-center gap-2 whitespace-nowrap rounded-[9px] border border-line bg-white px-[11px] py-2 text-[13px] font-bold max-[760px]:hidden">
        <CalendarDays className="size-[15px]" aria-hidden="true" />
        {actual.etiqueta}
      </div>
    );
  }
  return (
    <form ref={formulario} action={cambiarAmbito} className={cn("flex items-center gap-1.5 whitespace-nowrap text-[13px] font-bold", periodo && "max-[760px]:hidden")}>
      {periodo ? <CalendarDays className="size-[15px]" aria-hidden="true" /> : null}
      <label htmlFor={`ambito-${nombre}`} className={periodo ? "sr-only" : undefined}>
        {etiqueta ?? "Periodo"}
      </label>
      <select
        id={`ambito-${nombre}`}
        name={nombre}
        defaultValue={actual.id}
        key={actual.id}
        onChange={() => formulario.current?.requestSubmit()}
        className={cn(
          "control min-h-[34px] py-1.5 pr-6 pl-[9px] font-bold [background-position:calc(100%-13px)_14px,calc(100%-8px)_14px,0_0]",
          periodo ? "w-auto" : "w-20 min-w-20 max-[760px]:w-[63px] max-[760px]:min-w-[63px]",
        )}
      >
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.etiqueta}
          </option>
        ))}
      </select>
    </form>
  );
}

function MenuPerfil({ tutor }: { tutor: { nombre: string; correo: string } }) {
  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden" aria-label={`Opciones de ${tutor.nombre}`}>
        <Avatar nombre={tutor.nombre} />
        <span className="max-[760px]:hidden">
          <b className="block text-[12px] whitespace-nowrap">{tutor.nombre}</b>
          <small className="block text-[11px] whitespace-nowrap text-muted">Tutor</small>
        </span>
        <ChevronDown className="size-[15px]" aria-hidden="true" />
      </summary>
      <div className="absolute top-[46px] right-0 z-10 min-w-[200px] rounded-xl border border-line bg-white p-[5px] shadow-[0_12px_28px_#24345820]">
        <p className="px-[9px] pt-2 pb-1 text-[12px] text-muted">{tutor.correo}</p>
        <form action={cerrarSesion}>
          <button type="submit" className="flex w-full items-center gap-2 rounded-[7px] p-[9px] text-left text-sm hover:bg-lav">
            <LogOut className="size-[15px]" aria-hidden="true" />
            Cerrar sesión
          </button>
        </form>
      </div>
    </details>
  );
}
