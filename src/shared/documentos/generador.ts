import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { rellenarControles, type FilasRepetidas } from "./controles-word";

export type Formato = "docx" | "pdf";
export type Descarga = { nombre: string; mime: string; contenido: Buffer };

export const MIME = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
} as const;

const DIR_FORMATOS = path.join(process.cwd(), "docs", "formatos");

export async function leerPlantilla(nombre: string): Promise<Buffer> {
  return readFile(path.join(DIR_FORMATOS, path.basename(nombre)));
}

/**
 * GeneradorDocumentos.renderizar: rellena los controles de la plantilla
 * oficial y, si se pide PDF, convierte el DOCX con LibreOffice sin interfaz.
 */
export async function renderizar({
  plantilla,
  valores,
  repetidas,
  formato,
  nombre,
}: {
  plantilla: string;
  valores: Record<string, string>;
  repetidas?: FilasRepetidas;
  formato: Formato;
  nombre: string;
}): Promise<Descarga> {
  const docx = rellenarControles(await leerPlantilla(plantilla), valores, repetidas);
  if (formato === "docx") return { nombre: `${nombre}.docx`, mime: MIME.docx, contenido: docx };
  return { nombre: `${nombre}.pdf`, mime: MIME.pdf, contenido: await docxAPdf(docx) };
}

/**
 * Ruta de LibreOffice: SOFFICE_PATH (sin comillas alrededor, por si se
 * copiaron al .env) o, si no está, la instalación estándar de cada sistema.
 */
function rutaSoffice(): string {
  const configurada = process.env.SOFFICE_PATH?.trim().replace(/^(["'])(.*)\1$/, "$2");
  if (configurada) return configurada;
  return process.platform === "win32" ? "C:\\Program Files\\LibreOffice\\program\\soffice.exe" : "soffice";
}

/** Conversión DOCX → PDF con LibreOffice (soffice --headless). */
export async function docxAPdf(docx: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "awgst-"));
  try {
    const entrada = path.join(dir, "documento.docx");
    await writeFile(entrada, docx);
    const soffice = rutaSoffice();
    // Perfil temporal propio. Debe ser una URL file:/// válida: en Windows,
    // "file://C:\Users\..." hace que LibreOffice diga que bootstrap.ini está dañado.
    const perfil = pathToFileURL(path.join(dir, "perfil")).href;
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(
        /* turbopackIgnore: true */ soffice,
        [`-env:UserInstallation=${perfil}`, "--headless", "--norestore", "--convert-to", "pdf", "--outdir", dir, entrada],
        { stdio: "ignore", env: { ...process.env, HOME: dir }, windowsHide: true },
      );
      const limite = setTimeout(() => {
        proc.kill("SIGKILL");
        reject(new Error("Tiempo agotado al convertir a PDF"));
      }, 90_000);
      proc.on("error", (e) => {
        clearTimeout(limite);
        reject(e);
      });
      proc.on("exit", (codigo) => {
        clearTimeout(limite);
        if (codigo === 0) resolve();
        else reject(new Error(`soffice terminó con código ${codigo}`));
      });
    });
    return await readFile(path.join(dir, "documento.pdf"));
  } catch (e) {
    console.error("[AWGST] Conversión a PDF", e instanceof Error ? e.message : e);
    throw new ErrorAplicacion("OPERACION_FALLIDA", "No se pudo generar el PDF en este momento. Puedes descargar el Word.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Respuesta HTTP de descarga, privada y sin caché. */
export function respuestaDescarga(d: Descarga): Response {
  return new Response(new Uint8Array(d.contenido), {
    headers: {
      "Content-Type": d.mime,
      "Content-Disposition": `attachment; filename="${d.nombre.replace(/[^\w.\-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(d.nombre)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

export function fechaDocumento(fecha: string): string {
  const [a, m, d] = fecha.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}
