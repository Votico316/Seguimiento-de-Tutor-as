import type { ReactNode } from "react";
import { cn } from "./cn";

export type Columna<T> = {
  titulo: string;
  celda: (fila: T) => ReactNode;
  className?: string;
};

export function Tabla<T>({
  columnas,
  filas,
  clave,
  vacio = "Sin registros.",
  enTarjeta,
}: {
  columnas: Columna<T>[];
  filas: T[];
  clave: (fila: T, i: number) => string;
  vacio?: ReactNode;
  enTarjeta?: boolean;
}) {
  return (
    <div className="max-w-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap text-left">
        <thead>
          <tr>
            {columnas.map((c) => (
              <th
                key={c.titulo}
                scope="col"
                className={cn(
                  "border-b border-[#e8edf6] bg-th px-3 py-2.5 text-[12px] font-bold tracking-[0.3px] text-[#53627f]",
                  enTarjeta && "first:pl-[19px]",
                  c.className,
                )}
              >
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 ? (
            <tr>
              <td colSpan={columnas.length} className="px-3 py-4 text-[13px] text-muted">
                {vacio}
              </td>
            </tr>
          ) : (
            filas.map((f, i) => (
              <tr key={clave(f, i)} className="[&:last-child>td]:border-b-0">
                {columnas.map((c) => (
                  <td
                    key={c.titulo}
                    className={cn("border-b border-[#e8edf6] px-3 py-2.5 text-[13px]", enTarjeta && "first:pl-[19px]", c.className)}
                  >
                    {c.celda(f)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
