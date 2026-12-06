import "server-only";
import { ErrorAplicacion } from "@/shared/errores/errores";

/**
 * Reintentos (diseño técnico, sección 6): un alta repetida con el mismo
 * operacion_id devuelve el registro previo si el contenido coincide; si los
 * datos son distintos, se responde CONFLICTO.
 */
export function resolverReintento<T extends Record<string, unknown>>(
  previo: T | null,
  enviado: Record<string, unknown>,
): T {
  if (!previo) throw new ErrorAplicacion("NO_ENCONTRADO");
  const mismos = Object.entries(enviado).every(([k, v]) => normalizar(previo[k]) === normalizar(v));
  if (!mismos) {
    throw new ErrorAplicacion("CONFLICTO", "Este envío ya se había registrado con datos distintos. Recarga el formulario.");
  }
  return previo;
}

function normalizar(v: unknown) {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return String(new Date(v).getTime());
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
