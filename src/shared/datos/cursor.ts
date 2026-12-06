/** Cursor opaco de paginación: fecha (u otro orden) + ID como desempate. */
export function codificarCursor(partes: string[]): string {
  return Buffer.from(JSON.stringify(partes)).toString("base64url");
}

export function decodificarCursor(cursor: string | null | undefined, longitud: number): string[] | null {
  if (!cursor) return null;
  try {
    const partes = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (Array.isArray(partes) && partes.length === longitud && partes.every((p) => typeof p === "string")) {
      return partes.map((p) => p.replace(/[,()"\\]/g, ""));
    }
  } catch {}
  return null;
}
