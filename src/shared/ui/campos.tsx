import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export function Campos({ className, tres, ...props }: ComponentProps<"div"> & { tres?: boolean }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-[15px] max-[760px]:grid-cols-1",
        tres && "grid-cols-3",
        className,
      )}
      {...props}
    />
  );
}

export function Campo({
  etiqueta,
  htmlFor,
  completo,
  error,
  ayuda,
  children,
  className,
}: {
  etiqueta: ReactNode;
  htmlFor?: string;
  completo?: boolean;
  error?: string;
  ayuda?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", completo && "col-span-full", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-bold text-[#344360]">
        {etiqueta}
      </label>
      {children}
      {error ? (
        <p className="text-[12px] font-semibold text-[#b03a2e]" role="alert">
          {error}
        </p>
      ) : ayuda ? (
        <p className="text-[12px] text-muted">{ayuda}</p>
      ) : null}
    </div>
  );
}

export function Entrada({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("control", className)} {...props} />;
}

export function AreaTexto({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn("control", className)} {...props} />;
}

export function Selector({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn("control", className)} {...props} />;
}

export function PiePanel({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mt-[19px] flex flex-wrap justify-end gap-[9px]", className)} {...props} />;
}
