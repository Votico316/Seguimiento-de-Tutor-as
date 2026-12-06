import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export function Tarjeta({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("min-w-0 rounded-[var(--radius-card)] border border-line bg-white", className)}
      {...props}
    />
  );
}

export function TarjetaSimple({
  titulo,
  subtitulo,
  accion,
  children,
  className,
  ...props
}: { titulo: ReactNode; subtitulo?: ReactNode; accion?: ReactNode } & ComponentProps<"section">) {
  return (
    <Tarjeta className={cn("p-5 max-[1200px]:p-4", className)} {...props}>
      <CabeceraTarjeta titulo={titulo} subtitulo={subtitulo} accion={accion} />
      {children}
    </Tarjeta>
  );
}

export function CabeceraTarjeta({
  titulo,
  subtitulo,
  accion,
  className,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  accion?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3.5 flex flex-wrap items-center justify-between gap-2.5", className)}>
      <div>
        <h2>{titulo}</h2>
        {subtitulo ? <small className="mt-0.5 block text-[13px] text-muted">{subtitulo}</small> : null}
      </div>
      {accion}
    </div>
  );
}

/** Tarjeta de formulario del prototipo (padding 22px, separadores). */
export function TarjetaFormulario({ className, ...props }: ComponentProps<"section">) {
  return <Tarjeta className={cn("p-[22px] max-[760px]:p-[15px] [&_h2]:mb-[13px]", className)} {...props} />;
}

export function Separador() {
  return <hr className="my-5 border-0 border-t border-line" />;
}
