"use client";
import { useRef, useState, useTransition, type BaseSyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import type { Resultado } from "@/shared/errores/resultado";
import { useAviso } from "./aviso-flotante";

/**
 * Envío de un formulario de captura a una acción del servidor:
 * - genera el UUID de operación al comenzar el envío y lo reutiliza si se
 *   reintenta el mismo envío (evita duplicados),
 * - deshabilita el botón mientras se procesa,
 * - muestra los errores por campo y conserva la captura si algo falla.
 */
/** Valor provisional del UUID de operación hasta que comienza el envío. */
export const OPERACION_PENDIENTE = "00000000-0000-0000-0000-000000000000";

function nuevoUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function useEnvio<T extends FieldValues & { operacionId?: string }, R>(
  form: UseFormReturn<T>,
  accion: (datos: T) => Promise<Resultado<R>>,
  { alGuardar }: { alGuardar?: (datos: R, mensaje?: string) => void } = {},
) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const operacion = useRef<string | null>(null);
  const aviso = useAviso();
  const router = useRouter();

  // handleSubmit se invoca dentro del evento (no durante el render).
  const enviar = (evento?: BaseSyntheticEvent) => form.handleSubmit((valores) => {
    setError(null);
    operacion.current ??= nuevoUuid();
    const datos = { ...valores, operacionId: operacion.current };
    iniciar(async () => {
      let r: Resultado<R>;
      try {
        r = await accion(datos);
      } catch {
        setError("No se pudo contactar al servidor. Revisa tu conexión e intenta de nuevo.");
        return;
      }
      if (r.ok) {
        operacion.current = null;
        if (r.mensaje) aviso(r.mensaje);
        alGuardar?.(r.datos, r.mensaje);
        return;
      }
      if (r.codigo !== "OPERACION_FALLIDA") operacion.current = null;
      if (r.codigo === "SIN_SESION") {
        router.push("/iniciar-sesion?siguiente=" + encodeURIComponent(window.location.pathname));
        return;
      }
      if (r.campos) {
        for (const [campo, mensaje] of Object.entries(r.campos)) {
          form.setError(campo as Path<T>, { type: "server", message: mensaje });
        }
      }
      setError(r.mensaje);
    });
  })(evento);

  return { enviar, pendiente, error };
}
