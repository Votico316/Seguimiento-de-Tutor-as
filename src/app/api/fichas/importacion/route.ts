import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { esUuid } from "@/modules/alumnos/alumno.repository";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { prepararImportacion } from "@/modules/fichas/ficha.service";
import { TAMANO_MAXIMO } from "@/shared/archivos/almacen";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { respuestaError, SIN_CACHE } from "@/shared/errores/http";

export const runtime = "nodejs";

/**
 * Importación de ficha (HU-02): recibe el documento (multipart, campo
 * "archivo") y devuelve los valores extraídos para revisión. No guarda el
 * archivo ni escribe en la base: eso ocurre al confirmar la ficha.
 */
export async function POST(request: Request) {
  try {
    const tutor = await requerirTutorOperacion();
    const largo = Number(request.headers.get("content-length") ?? 0);
    if (largo > TAMANO_MAXIMO + 64 * 1024) throw new ErrorAplicacion("VALIDACION", "El archivo supera 10 MiB.");
    const datos = await request.formData().catch(() => {
      throw new ErrorAplicacion("VALIDACION", "Solicitud inválida.");
    });
    const archivo = datos.get("archivo");
    if (!(archivo instanceof File)) throw new ErrorAplicacion("VALIDACION", "Selecciona un archivo PDF o Word.");
    const ap = datos.get("alumnoPeriodoId");
    const borrador = await prepararImportacion(tutor, await obtenerAmbito(tutor), {
      contenido: Buffer.from(await archivo.arrayBuffer()),
      nombreOriginal: archivo.name || "ficha",
      alumnoPeriodoId: typeof ap === "string" && esUuid(ap) ? ap : undefined,
    });
    return Response.json(borrador, { headers: SIN_CACHE });
  } catch (e) {
    return respuestaError(e);
  }
}
