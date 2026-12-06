"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { Selector } from "@/shared/ui/campos";

export type OpcionAlumno = {
  alumnoPeriodoId: string;
  alumnoId: string;
  etiqueta: string;
  nombreCompleto: string;
  matricula: string;
  carrera: string;
  grupo: string;
};

/**
 * Selector de alumno tutorado. Devuelve el ID de la inscripción
 * (alumnoPeriodoId) y lo refleja en la URL para que la pantalla cargue
 * los datos del alumno elegido.
 */
export function SelectorAlumno({
  opciones,
  value,
  onChange,
  sincronizarUrl = true,
  ...props
}: {
  opciones: OpcionAlumno[];
  value: string;
  onChange?: (alumnoPeriodoId: string) => void;
  sincronizarUrl?: boolean;
} & Omit<ComponentProps<"select">, "value" | "onChange">) {
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();

  return (
    <Selector
      {...props}
      value={value}
      onChange={(e) => {
        onChange?.(e.target.value);
        if (sincronizarUrl) {
          const p = new URLSearchParams(params.toString());
          p.set("alumno", e.target.value);
          p.delete("cursor");
          router.replace(`${ruta}?${p.toString()}`, { scroll: false });
        }
      }}
    >
      {opciones.length === 0 ? <option value="">Sin alumnos en el grupo</option> : null}
      {opciones.map((o) => (
        <option key={o.alumnoPeriodoId} value={o.alumnoPeriodoId}>
          {o.etiqueta}
        </option>
      ))}
    </Selector>
  );
}
