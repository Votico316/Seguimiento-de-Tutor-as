import { aErrorAplicacion, type CodigoError, type ErroresCampo } from "./errores";

/** Respuesta de las acciones de servidor hacia los formularios. */
export type Resultado<T> =
  | { ok: true; datos: T; mensaje?: string }
  | { ok: false; codigo: CodigoError; mensaje: string; campos?: ErroresCampo; extra?: unknown };

export async function ejecutar<T>(fn: () => Promise<T>, mensajeOk?: string): Promise<Resultado<T>> {
  try {
    return { ok: true, datos: await fn(), mensaje: mensajeOk };
  } catch (e) {
    const err = aErrorAplicacion(e);
    return {
      ok: false,
      codigo: err.codigo,
      mensaje: err.message,
      campos: err.campos,
      extra: (err as { extra?: unknown }).extra,
    };
  }
}
