import { Download, FileText } from "lucide-react";
import { BotonDescarga } from "@/shared/ui/boton";

/** Botones de descarga del formato oficial (PDF y Word). */
export function DescargasCanalizacion({ id, compacto }: { id: string; compacto?: boolean }) {
  const base = `/api/canalizaciones/${id}/documento?formato=`;
  if (compacto) {
    return (
      <span className="flex gap-3">
        <a className="font-bold text-brand hover:underline" href={`${base}pdf`}>
          PDF
        </a>
        <a className="font-bold text-brand hover:underline" href={`${base}docx`}>
          Word
        </a>
      </span>
    );
  }
  return (
    <div className="grid gap-[9px]">
      <BotonDescarga href={`${base}pdf`} variante="secundario">
        <Download aria-hidden="true" />
        Descargar PDF
      </BotonDescarga>
      <BotonDescarga href={`${base}docx`} variante="secundario">
        <FileText aria-hidden="true" />
        Exportar a Word
      </BotonDescarga>
    </div>
  );
}
