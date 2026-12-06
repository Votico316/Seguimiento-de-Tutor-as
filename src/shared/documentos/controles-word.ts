import "server-only";
import PizZip from "pizzip";
import { DOMParser, XMLSerializer, type Element as XElement, type Node as XNode } from "@xmldom/xmldom";

/**
 * Lectura y llenado de los controles de contenido de Word (w:sdt) de las
 * plantillas AWGST. Cada control se identifica por su etiqueta interna
 * (w:tag), por ejemplo "matricula" o "nombreCompleto".
 */
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

export type ControlLeido = { texto: string; marcador: boolean; alias?: string };

function hijos(el: XNode, nombre: string): XElement[] {
  const r: XElement[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && (n as XElement).localName === nombre && (n as XElement).namespaceURI === W) r.push(n as XElement);
  }
  return r;
}

function hijo(el: XNode, nombre: string): XElement | undefined {
  return hijos(el, nombre)[0];
}

function todos(el: XNode, nombre: string): XElement[] {
  return Array.from((el as XElement).getElementsByTagNameNS(W, nombre));
}

function etiqueta(sdt: XElement): string | null {
  const pr = hijo(sdt, "sdtPr");
  const tag = pr && hijo(pr, "tag");
  return tag?.getAttributeNS(W, "val") ?? tag?.getAttribute("w:val") ?? null;
}

function textoDe(nodo: XNode): string {
  let t = "";
  const recorrer = (n: XNode) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      const e = c as XElement;
      if (e.namespaceURI === W) {
        if (e.localName === "t") t += e.textContent ?? "";
        else if (e.localName === "br" || e.localName === "cr") t += "\n";
        else if (e.localName === "tab") t += "\t";
        else if (e.localName === "p" && t && !t.endsWith("\n")) {
          recorrer(e);
          t += "\n";
          continue;
        }
      }
      recorrer(e);
    }
  };
  recorrer(nodo);
  return t.replace(/\n+$/, "");
}

function abrir(buffer: Buffer | Uint8Array) {
  const zip = new PizZip(buffer);
  const archivo = zip.file("word/document.xml");
  if (!archivo) throw new Error("El archivo no es un documento de Word válido.");
  const doc = new DOMParser().parseFromString(archivo.asText(), "text/xml");
  return { zip, doc };
}

/** Lee el texto de cada control etiquetado del documento. */
export function leerControles(buffer: Buffer | Uint8Array): Record<string, ControlLeido> {
  const { doc } = abrir(buffer);
  const r: Record<string, ControlLeido> = {};
  for (const sdt of todos(doc, "sdt")) {
    const tag = etiqueta(sdt);
    if (!tag || r[tag]) continue;
    const pr = hijo(sdt, "sdtPr")!;
    const contenido = hijo(sdt, "sdtContent");
    const alias = hijo(pr, "alias")?.getAttribute("w:val") ?? undefined;
    r[tag] = { texto: contenido ? textoDe(contenido).trim() : "", marcador: !!hijo(pr, "showingPlcHdr"), alias };
  }
  return r;
}

/** Escribe un valor en un control conservando el formato de su primer texto. */
function escribir(doc: ReturnType<DOMParser["parseFromString"]>, sdt: XElement, valor: string) {
  const pr = hijo(sdt, "sdtPr")!;
  const plc = hijo(pr, "showingPlcHdr");
  if (plc) pr.removeChild(plc);
  const contenido = hijo(sdt, "sdtContent");
  if (!contenido) return;

  const runs = todos(contenido, "r");
  const primero = runs[0];
  const rPr = primero ? hijo(primero, "rPr")?.cloneNode(true) : undefined;
  if (rPr) {
    const estilo = hijo(rPr, "rStyle");
    if (estilo && /placeholder|marcador/i.test(estilo.getAttribute("w:val") ?? "")) rPr.removeChild(estilo);
  }

  const nuevo = doc.createElementNS(W, "w:r");
  if (rPr) nuevo.appendChild(rPr);
  const lineas = valor.replace(/\r\n?/g, "\n").split("\n");
  lineas.forEach((linea, i) => {
    if (i > 0) nuevo.appendChild(doc.createElementNS(W, "w:br"));
    const t = doc.createElementNS(W, "w:t");
    t.setAttribute("xml:space", "preserve");
    t.appendChild(doc.createTextNode(linea));
    nuevo.appendChild(t);
  });

  const parrafos = hijos(contenido, "p");
  if (parrafos.length > 0) {
    // Control de bloque: se conserva el primer párrafo y sus propiedades.
    const p = parrafos[0];
    parrafos.slice(1).forEach((x) => contenido.removeChild(x));
    for (const c of Array.from(p.childNodes) as XNode[]) {
      if (!(c.nodeType === 1 && (c as XElement).localName === "pPr")) p.removeChild(c);
    }
    p.appendChild(nuevo);
  } else {
    while (contenido.firstChild) contenido.removeChild(contenido.firstChild);
    contenido.appendChild(nuevo);
  }
}

function ancestro(n: XNode, nombre: string): XElement | null {
  let a = n.parentNode;
  while (a) {
    if (a.nodeType === 1 && (a as XElement).localName === nombre && (a as XElement).namespaceURI === W) return a as XElement;
    a = a.parentNode;
  }
  return null;
}

export type FilasRepetidas = {
  /** Etiquetas de la fila modelo: prefijo + "01_" + campo (ej. "detalle_01_matricula"). */
  prefijo: string;
  filas: Record<string, string>[];
  /** Texto si no hay filas (se escribe en el primer campo). */
  vacio?: string;
};

/**
 * Rellena los controles indicados. Con `repetidas`, usa la primera fila de la
 * tabla como modelo, elimina las filas de ejemplo y crea una fila por dato.
 */
export function rellenarControles(
  buffer: Buffer | Uint8Array,
  valores: Record<string, string>,
  repetidas?: FilasRepetidas,
): Buffer {
  const { zip, doc } = abrir(buffer);

  if (repetidas) {
    const re = new RegExp(`^${repetidas.prefijo}(\\d+)_(.+)$`);
    const filasTabla = new Map<string, XElement>();
    for (const sdt of todos(doc, "sdt")) {
      const m = etiqueta(sdt)?.match(re);
      const tr = m && ancestro(sdt, "tr");
      if (m && tr) filasTabla.set(m[1], tr);
    }
    const claves = [...filasTabla.keys()].sort();
    const modelo = claves.length ? filasTabla.get(claves[0])! : null;
    if (modelo) {
      const padre = modelo.parentNode!;
      const datos = repetidas.filas.length ? repetidas.filas : [{ __vacio: repetidas.vacio ?? "Sin registros" }];
      for (const fila of datos) {
        const copia = modelo.cloneNode(true) as XElement;
        for (const sdt of todos(copia, "sdt")) {
          const m = etiqueta(sdt)?.match(re);
          if (!m) continue;
          const campo = m[2];
          const valor = "__vacio" in fila ? (todos(copia, "sdt")[0] === sdt ? fila.__vacio : "") : fila[campo] ?? "";
          escribir(doc, sdt, valor);
        }
        padre.insertBefore(copia, modelo);
      }
      for (const k of claves) padre.removeChild(filasTabla.get(k)!);
    }
  }

  for (const sdt of todos(doc, "sdt")) {
    const tag = etiqueta(sdt);
    if (tag && tag in valores) escribir(doc, sdt, valores[tag] ?? "");
  }

  zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
}
