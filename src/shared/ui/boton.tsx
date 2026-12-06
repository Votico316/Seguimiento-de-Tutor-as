import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const botonVariantes = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-transparent text-sm font-bold leading-[1.35] transition-colors disabled:opacity-60 disabled:cursor-default [&_svg]:size-[15px] [&_svg]:shrink-0",
  {
    variants: {
      variante: {
        primario: "bg-brand text-white hover:bg-brand-hover px-[13px] py-[9px] min-h-[39px]",
        claro: "bg-white text-[#25357d] hover:bg-lav px-[13px] py-[9px] min-h-[39px]",
        secundario: "bg-white text-ink border-[#dce4f0] hover:bg-[#f4f6ff] px-[13px] py-[9px] min-h-[39px]",
        texto: "bg-transparent text-brand p-1 min-h-0 hover:underline",
        icono: "bg-transparent border-line text-ink min-h-[34px] p-1.5 hover:bg-[#eef1ff]",
      },
    },
    defaultVariants: { variante: "primario" },
  },
);

type Variantes = VariantProps<typeof botonVariantes>;

export function Boton({ className, variante, type = "button", ...props }: ComponentProps<"button"> & Variantes) {
  return <button type={type} className={cn(botonVariantes({ variante }), className)} {...props} />;
}

export function BotonEnlace({ className, variante, ...props }: ComponentProps<typeof Link> & Variantes) {
  return <Link className={cn(botonVariantes({ variante }), className)} {...props} />;
}

/** Enlace a descargas: usa <a> para que el navegador gestione el archivo. */
export function BotonDescarga({ className, variante, ...props }: ComponentProps<"a"> & Variantes) {
  return <a className={cn(botonVariantes({ variante }), className)} {...props} />;
}
