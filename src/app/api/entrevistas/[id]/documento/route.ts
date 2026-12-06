import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { generarDocumentoEntrevista } from "@/modules/entrevistas/entrevista.service";
import { respuestaDescarga } from "@/shared/documentos/generador";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { respuestaError } from "@/shared/errores/http";

export const runtime = "nodejs";

/** Entrevista registrada en el formato oficial: ?formato=docx|pdf */
export async function GET(request: Request, { params }: RouteContext<"/api/entrevistas/[id]/documento">) {
  try {
    const tutor = await requerirTutorOperacion();
    const { id } = await params;
    const formato = new URL(request.url).searchParams.get("formato");
    if (formato !== "docx" && formato !== "pdf") throw new ErrorAplicacion("VALIDACION", "El formato debe ser docx o pdf.");
    return respuestaDescarga(await generarDocumentoEntrevista(tutor, id, formato));
  } catch (e) {
    return respuestaError(e);
  }
}
