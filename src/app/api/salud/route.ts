import { SIN_CACHE } from "@/shared/errores/http";

export const dynamic = "force-dynamic";

/** Verificación de disponibilidad para Render (no consulta datos). */
export function GET() {
  return Response.json({ estado: "ok" }, { headers: SIN_CACHE });
}
