import "server-only";
import { NextResponse } from "next/server";
import { aErrorAplicacion, ESTADO_HTTP } from "./errores";

export const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;

/** Respuesta JSON de error para Route Handlers (400, 401, 404, 409, 500). */
export function respuestaError(e: unknown) {
  const err = aErrorAplicacion(e);
  return NextResponse.json(
    { codigo: err.codigo, mensaje: err.message, campos: err.campos },
    { status: ESTADO_HTTP[err.codigo], headers: SIN_CACHE },
  );
}
