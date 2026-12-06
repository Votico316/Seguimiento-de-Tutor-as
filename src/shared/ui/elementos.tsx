import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

export type Tono = "" | "green" | "amber" | "rose" | "teal" | "orange" | "peach";

const TONOS_ETIQUETA: Record<string, string> = {
  "": "bg-[#eef1ff] text-[#35439d]",
  green: "bg-[#e4f5ec] text-[#176749]",
  amber: "bg-[#fff2e1] text-[#8b4a16]",
  rose: "bg-[#f9eafa] text-[#884087]",
};

export function Etiqueta({ tono = "", children }: { tono?: Tono; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex w-max items-center rounded-full px-2 py-[3px] text-[11px] font-bold",
        TONOS_ETIQUETA[tono] ?? TONOS_ETIQUETA[""],
      )}
    >
      {children}
    </span>
  );
}

const TONOS_MARCA: Record<string, string> = {
  "": "bg-[#eef0ff] text-[#4546ae]",
  teal: "bg-[#e5f6ef] text-[#1d7961]",
  orange: "bg-[#fff2e4] text-[#9c571f]",
};

export function Marca({ icono: Icono, tono = "", mini }: { icono: LucideIcon; tono?: Tono; mini?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid flex-none place-items-center",
        mini ? "size-[34px] rounded-[9px] [&_svg]:size-[17px]" : "size-[43px] rounded-[11px] [&_svg]:size-[19px]",
        TONOS_MARCA[tono] ?? TONOS_MARCA[""],
      )}
    >
      <Icono strokeWidth={2} />
    </span>
  );
}

const TONOS_AVATAR = ["bg-[#e9eaff] text-[#3642a0]", "bg-[#e5f5ec] text-[#187e63]", "bg-[#fceee5] text-[#98592e]"];

export function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter((p) => /^\p{L}/u.test(p));
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

function tonoDe(texto: string) {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONOS_AVATAR[h % TONOS_AVATAR.length];
}

export function Avatar({ nombre, className }: { nombre: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 flex-none place-items-center rounded-full text-[12px] font-extrabold",
        tonoDe(nombre),
        className,
      )}
    >
      {iniciales(nombre)}
    </span>
  );
}

export function Persona({ nombre }: { nombre: string }) {
  return (
    <span className="flex items-center gap-2 font-bold">
      <Avatar nombre={nombre} className="size-7 text-[10px]" />
      {nombre}
    </span>
  );
}

export function Encabezado({ titulo, descripcion, accion }: { titulo: string; descripcion: string; accion?: ReactNode }) {
  return (
    <div className="mb-[25px] flex items-end justify-between gap-[15px] max-[760px]:mb-[18px] max-[760px]:flex-col max-[760px]:items-start">
      <div>
        <h1 tabIndex={-1}>{titulo}</h1>
        <p className="mt-2 text-muted max-[760px]:text-sm">{descripcion}</p>
      </div>
      {accion}
    </div>
  );
}

/** Disposición de módulo: contenido principal y columna lateral de 280px. */
export function DosColumnas({ principal, lateral }: { principal: ReactNode; lateral: ReactNode }) {
  return (
    <div className="grid items-start gap-[19px] grid-cols-[minmax(0,1fr)_280px] max-[1010px]:grid-cols-1">
      <div className="grid min-w-0 gap-[17px]">{principal}</div>
      <aside className="grid min-w-0 gap-[17px]">{lateral}</aside>
    </div>
  );
}

export function Aviso({
  tono = "info",
  children,
  className,
}: {
  tono?: "info" | "error" | "exito" | "advertencia";
  children: ReactNode;
  className?: string;
}) {
  const estilos = {
    info: "border-[#cfd7f6] bg-[#f5f7ff] text-[#2b3a7a]",
    error: "border-[#f1c7c2] bg-[#fdf2f1] text-[#8f2d22]",
    exito: "border-[#bfe5d2] bg-[#effaf4] text-[#176749]",
    advertencia: "border-[#f3d9b5] bg-[#fff8ee] text-[#7c4413]",
  }[tono];
  return (
    <div role={tono === "error" ? "alert" : "status"} className={cn("rounded-xl border px-3.5 py-3 text-[13px]", estilos, className)}>
      {children}
    </div>
  );
}

export function ListaDetalles({ className, ...props }: ComponentProps<"dl">) {
  return <dl className={cn("m-0 [&_dt]:text-[12px] [&_dt]:text-muted [&_dd]:mb-3 [&_dd]:text-sm [&_dd]:font-bold", className)} {...props} />;
}
