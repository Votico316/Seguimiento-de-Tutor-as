import Link from "next/link";
import { cn } from "@/shared/ui/cn";

export const PESTANAS = [
  ["ficha", "Ficha técnica"],
  ["entrevistas", "Entrevistas"],
  ["atenciones", "Atenciones"],
  ["seguimientos", "Seguimientos"],
  ["canalizaciones", "Canalizaciones"],
  ["historial", "Historial"],
] as const;

export type Pestana = (typeof PESTANAS)[number][0];

export function esPestana(v: unknown): v is Pestana {
  return PESTANAS.some(([id]) => id === v);
}

/** Pestañas del expediente. Cada pestaña se carga al solicitarla. */
export function PestanasExpediente({ activa, href }: { activa: Pestana; href: (p: Pestana) => string }) {
  return (
    <nav className="flex gap-[18px] overflow-auto border-b border-line px-[19px] max-[760px]:gap-3 max-[760px]:px-3" aria-label="Secciones del expediente">
      {PESTANAS.map(([id, etiqueta]) => (
        <Link
          key={id}
          href={href(id)}
          scroll={false}
          aria-current={activa === id ? "page" : undefined}
          className={cn(
            "flex min-h-[45px] items-center border-b-2 border-transparent px-[3px] text-[13px] font-bold whitespace-nowrap text-muted",
            activa === id && "border-brand text-brand",
          )}
        >
          {etiqueta}
        </Link>
      ))}
    </nav>
  );
}
