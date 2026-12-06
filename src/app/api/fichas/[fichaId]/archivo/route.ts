import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { obtenerArchivoDeFicha } from "@/modules/fichas/ficha.repository";
import { leerArchivo } from "@/shared/archivos/almacen";
import { respuestaDescarga } from "@/shared/documentos/generador";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { respuestaError } from "@/shared/errores/http";

export const runtime = "nodejs";

/**
 * ServicioFicha.descargarFicha: primero se resuelve la ficha con los permisos
 * del tutor (RLS) y después se lee solo el objeto asociado.
 */
export async function GET(_req: Request, { params }: RouteContext<"/api/fichas/[fichaId]/archivo">) {
  try {
    const tutor = await requerirTutorOperacion();
    const { fichaId } = await params;
    const archivo = await obtenerArchivoDeFicha(tutor.supabase, fichaId);
    if (!archivo) throw new ErrorAplicacion("NO_ENCONTRADO");
    const contenido = await leerArchivo(tutor.supabase, archivo.objectKey);
    return respuestaDescarga({ nombre: archivo.nombreOriginal, mime: archivo.mimeType, contenido });
  } catch (e) {
    return respuestaError(e);
  }
}
