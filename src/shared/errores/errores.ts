/**
 * Códigos comunes de error de la aplicación (diseño técnico, sección 6).
 * Los mensajes de infraestructura nunca llegan a la interfaz.
 */
export type CodigoError =
  | "VALIDACION"
  | "SIN_SESION"
  | "NO_ENCONTRADO"
  | "CONFLICTO"
  | "OPERACION_FALLIDA";

export const ESTADO_HTTP: Record<CodigoError, number> = {
  VALIDACION: 400,
  SIN_SESION: 401,
  NO_ENCONTRADO: 404,
  CONFLICTO: 409,
  OPERACION_FALLIDA: 500,
};

export const MENSAJE_POR_DEFECTO: Record<CodigoError, string> = {
  VALIDACION: "Revisa los campos marcados.",
  SIN_SESION: "Tu sesión terminó. Vuelve a iniciar sesión.",
  NO_ENCONTRADO: "El registro no existe o no pertenece a tus grupos asignados.",
  CONFLICTO: "Otra persona guardó cambios antes que tú. Recarga para ver la versión actual.",
  OPERACION_FALLIDA: "No se pudo completar la operación. Intenta de nuevo.",
};

export type ErroresCampo = Record<string, string>;

export class ErrorAplicacion extends Error {
  constructor(
    public readonly codigo: CodigoError,
    mensaje?: string,
    public readonly campos?: ErroresCampo,
  ) {
    super(mensaje ?? MENSAJE_POR_DEFECTO[codigo]);
    this.name = "ErrorAplicacion";
  }
}

type ErrorPostgrest = { code?: string; message?: string } | null | undefined;

/** Quita el prefijo "VALIDACION: " que usa guardar_ficha y pone mayúscula inicial. */
function mensajeDeBase(mensaje: string | undefined, codigo: CodigoError) {
  if (!mensaje) return MENSAJE_POR_DEFECTO[codigo];
  const limpio = mensaje.replace(/^[A-Z_]+:\s*/, "").trim();
  return limpio ? limpio.charAt(0).toUpperCase() + limpio.slice(1) + (limpio.endsWith(".") ? "" : ".") : MENSAJE_POR_DEFECTO[codigo];
}

/** Traduce los SQLSTATE documentados por la base a códigos de la aplicación. */
export function desdePostgrest(error: ErrorPostgrest): ErrorAplicacion {
  switch (error?.code) {
    case "AW400":
      return new ErrorAplicacion("VALIDACION", mensajeDeBase(error.message, "VALIDACION"));
    case "AW404":
      return new ErrorAplicacion("NO_ENCONTRADO");
    case "AW409":
      return new ErrorAplicacion("CONFLICTO", mensajeDeBase(error.message, "CONFLICTO"));
    case "42501":
    case "PGRST116":
      return new ErrorAplicacion("NO_ENCONTRADO");
    case "23514":
    case "22P02":
    case "23503":
      return new ErrorAplicacion("VALIDACION", "Algún dato no cumple las reglas del sistema.");
    case "PGRST301":
    case "PGRST303":
      return new ErrorAplicacion("SIN_SESION");
    default:
      console.error("[AWGST] Error de datos", error?.code ?? "sin código");
      return new ErrorAplicacion("OPERACION_FALLIDA");
  }
}

export function aErrorAplicacion(e: unknown): ErrorAplicacion {
  if (e instanceof ErrorAplicacion) return e;
  console.error("[AWGST] Error inesperado", e instanceof Error ? e.name + ": " + e.message : e);
  return new ErrorAplicacion("OPERACION_FALLIDA");
}
