import "server-only";
import PizZip from "pizzip";
import { leerControles } from "@/shared/documentos/controles-word";
import { normalizarTexto } from "./ficha.cotejo";

/** Etiquetas internas de la plantilla Ficha_de_Identificacion_HU02_AWGST.docx. */
export const CAMPOS_PLANTILLA = [
  "nombreCompleto",
  "correo",
  "telefono",
  "curp",
  "domicilio",
  "matricula",
  "carrera",
  "grupo",
  "semestre",
  "periodoAcademico",
  "promedioAnterior",
  "tutor",
  "fechaCaptura",
] as const;
export type CampoPlantilla = (typeof CAMPOS_PLANTILLA)[number];

export type TipoDocumento = "pdf" | "docx";

export type Extraccion = {
  tipo: TipoDocumento;
  valores: Partial<Record<CampoPlantilla, string>>;
  /** PDF sin texto seleccionable (escaneado o imagen). */
  sinTexto: boolean;
};

/** Detecta el tipo real por contenido, no por extensión. */
export function detectarTipo(buffer: Buffer): TipoDocumento | "doc" | null {
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) return "doc";
  if (buffer[0] === 0x50 && buffer[1] === 0x4b) {
    try {
      return new PizZip(buffer).file("word/document.xml") ? "docx" : null;
    } catch {
      return null;
    }
  }
  return null;
}

// Etiquetas visibles del formato (en DOCX y en el PDF exportado de Word).
const ETIQUETAS: [CampoPlantilla, RegExp][] = [
  ["nombreCompleto", /^nombre completo( del alumno)?$/],
  ["correo", /^correo( electronico)?$/],
  ["telefono", /^telefono( de contacto)?$/],
  ["curp", /^curp$/],
  ["domicilio", /^domicilio$/],
  ["matricula", /^(numero de control( o matricula)?|matricula)$/],
  ["carrera", /^carrera$/],
  ["grupo", /^grupo$/],
  ["semestre", /^semestre$/],
  ["periodoAcademico", /^periodo( academico)?$/],
  ["promedioAnterior", /^promedio( anterior)?$/],
  ["tutor", /^nombre del tutor$/],
  ["fechaCaptura", /^fecha( de captura)?$/],
];
const SECCIONES = /^(datos generales|datos academicos|datos de tutoria|sistema de tutorias awgst|ficha de identificacion.*|capture los datos.*)$/;
// Textos de ejemplo de los controles sin rellenar.
const MARCADORES = new Set(
  [
    "Nombre(s) y apellidos",
    "Escriba el correo",
    "Escriba el número",
    "Escriba la CURP",
    "Calle, número, colonia y municipio",
    "Escriba el número de control",
    "Nombre de la carrera",
    "Clave del grupo",
    "Número de semestre",
    "Clave o nombre del periodo",
    "Escriba el promedio",
    "DD/MM/AAAA",
  ].map(normalizarTexto),
);

function etiquetaDe(linea: string): CampoPlantilla | null {
  const t = normalizarTexto(linea)
    .replace(/\*/g, "")
    .replace(/\s+(opcional|si aplica)$/, "")
    .replace(/:$/, "")
    .trim();
  return ETIQUETAS.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** Ubica cada campo por su etiqueta y toma las líneas siguientes hasta la próxima etiqueta. */
export function extraerPorEtiquetas(lineas: string[]): Partial<Record<CampoPlantilla, string>> {
  const valores: Partial<Record<CampoPlantilla, string>> = {};
  let actual: CampoPlantilla | null = null;
  let partes: string[] = [];
  const cerrar = () => {
    if (actual && partes.length && !valores[actual]) valores[actual] = partes.join(" ").replace(/\s+/g, " ").trim();
    partes = [];
  };
  for (const cruda of lineas) {
    const linea = cruda.trim();
    if (!linea) continue;
    const campo = etiquetaDe(linea);
    if (campo) {
      cerrar();
      actual = campo;
      continue;
    }
    // "Etiqueta: valor" en la misma línea
    const enLinea = linea.match(/^([^:]{3,40}):\s*(.+)$/);
    const campoEnLinea = enLinea ? etiquetaDe(enLinea[1]) : null;
    if (campoEnLinea && enLinea) {
      cerrar();
      actual = null;
      valores[campoEnLinea] ??= enLinea[2].trim();
      continue;
    }
    if (SECCIONES.test(normalizarTexto(linea))) {
      cerrar();
      actual = null;
      continue;
    }
    if (actual && !MARCADORES.has(normalizarTexto(linea))) partes.push(linea);
  }
  cerrar();
  return valores;
}

function lineasDocx(buffer: Buffer): string[] {
  const xml = new PizZip(buffer).file("word/document.xml")?.asText() ?? "";
  return xml
    .replace(/<w:tab\/>/g, " ")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .split("\n");
}

async function lineasPdf(buffer: Buffer): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return text.split(/\r?\n/);
}

/**
 * ExtractorFicha.extraer: DOCX por las etiquetas internas de los controles de
 * Word (y por las etiquetas visibles si el documento no las conserva); PDF con
 * texto por las etiquetas del formato. Devuelve valores parciales.
 */
export async function extraerFicha(buffer: Buffer, tipo: TipoDocumento): Promise<Extraccion> {
  if (tipo === "docx") {
    const controles = leerControles(buffer);
    const valores: Partial<Record<CampoPlantilla, string>> = {};
    for (const campo of CAMPOS_PLANTILLA) {
      const c = controles[campo];
      if (c && !c.marcador && c.texto.trim() && !MARCADORES.has(normalizarTexto(c.texto))) valores[campo] = c.texto.trim();
    }
    const porTexto = extraerPorEtiquetas(lineasDocx(buffer));
    for (const campo of CAMPOS_PLANTILLA) if (!controles[campo] && porTexto[campo]) valores[campo] = porTexto[campo];
    return { tipo, valores, sinTexto: false };
  }
  const lineas = await lineasPdf(buffer);
  const caracteres = lineas.join("").replace(/\s/g, "").length;
  if (caracteres < 40) return { tipo, valores: {}, sinTexto: true };
  return { tipo, valores: extraerPorEtiquetas(lineas), sinTexto: false };
}
