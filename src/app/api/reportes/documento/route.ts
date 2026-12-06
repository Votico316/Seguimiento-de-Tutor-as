import { requerirTutorOperacion } from "@/modules/acceso/acceso.service";
import { obtenerAmbito } from "@/modules/alumnos/ambito.service";
import { exigirFiltros, exportar, resolverFiltros } from "@/modules/reportes/reporte.service";
import { respuestaDescarga } from "@/shared/documentos/generador";
import { ErrorAplicacion } from "@/shared/errores/errores";
import { respuestaError } from "@/shared/errores/http";

export const runtime = "nodejs";

/** Descarga del reporte HU-08 con los mismos filtros de la vista previa: ?formato=docx|pdf */
export async function GET(request: Request) {
  try {
    const tutor = await requerirTutorOperacion();
    const sp = new URL(request.url).searchParams;
    const formato = sp.get("formato");
    if (formato !== "docx" && formato !== "pdf") throw new ErrorAplicacion("VALIDACION", "El formato debe ser docx o pdf.");
    const entrada = Object.fromEntries(["tipo", "periodo", "grupo", "desde", "hasta"].map((k) => [k, sp.get(k) ?? undefined]));
    const filtros = exigirFiltros(resolverFiltros(await obtenerAmbito(tutor), entrada));
    return respuestaDescarga(await exportar(tutor, filtros, formato));
  } catch (e) {
    return respuestaError(e);
  }
}
