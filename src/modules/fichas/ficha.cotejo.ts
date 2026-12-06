/**
 * Cotejo de los datos leídos de un documento con el padrón (HU-02, paso 1).
 * Se usa en el navegador (revisión) y en el servidor (guardado), así ambas
 * partes aplican exactamente la misma regla.
 */
import { nombreCarrera, normalizarMatricula } from "@/modules/alumnos/alumno.types";

export const REGEX_CURP = /^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[A-Z0-9][0-9]$/;
export const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** minúsculas, sin acentos, guiones unificados y espacios simples. */
export function normalizarTexto(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function mismaMatricula(a: string, b: string): boolean {
  return normalizarMatricula(a).replace(/\s+/g, "") === normalizarMatricula(b).replace(/\s+/g, "");
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function marcasPeriodo(v: string) {
  const t = normalizarTexto(v);
  const anios = new Set(t.match(/\b(19|20)\d{2}\b/g) ?? []);
  const meses = new Set((t.match(/[a-z]+/g) ?? []).map((p) => p.slice(0, 3)).filter((p) => MESES.includes(p)));
  return { anios, meses };
}

const iguales = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));

/**
 * Compara el periodo escrito en el documento con el del padrón.
 * "coincide" | "distinto" | "dudoso" (no se pudo interpretar).
 */
export function cotejarPeriodo(documento: string, periodo: { clave: string; nombre: string }): "coincide" | "distinto" | "dudoso" {
  const d = normalizarTexto(documento);
  if (!d) return "dudoso";
  if (d === normalizarTexto(periodo.nombre) || d === normalizarTexto(periodo.clave)) return "coincide";
  const md = marcasPeriodo(documento);
  if (md.anios.size === 0 && md.meses.size === 0) return "dudoso";
  const mp = marcasPeriodo(`${periodo.nombre} ${periodo.clave}`);
  if (md.anios.size && !iguales(md.anios, mp.anios)) return "distinto";
  if (md.meses.size && !iguales(md.meses, mp.meses)) return "distinto";
  return md.anios.size && md.meses.size ? "coincide" : "dudoso";
}

export function coincideCarrera(documento: string, clave: string): boolean {
  const d = normalizarTexto(documento).replace(/^ing\.?\s/, "ingenieria ");
  return d === normalizarTexto(clave) || d === normalizarTexto(nombreCarrera(clave));
}

/** "A", "7A", "7.º A", "7° A"… contra clave y semestre del grupo. */
export function coincideGrupo(documento: string, claveGrupo: string, semestre: number): boolean {
  const d = normalizarTexto(documento).replace(/[.ºo°]/g, " ");
  const letra = d.match(/([a-z]+)\s*$/)?.[1];
  const numero = d.match(/\d+/)?.[0];
  if (!letra || letra !== normalizarTexto(claveGrupo)) return d.replace(/\s/g, "") === normalizarTexto(claveGrupo).replace(/\s/g, "");
  return !numero || Number(numero) === semestre;
}

export function coincideSemestre(documento: string, semestre: number): boolean {
  const n = normalizarTexto(documento).match(/\d+/)?.[0];
  return !!n && Number(n) === semestre;
}

/**
 * Fecha de nacimiento codificada en la CURP (posiciones 5 a 10, AAMMDD).
 * El carácter 17 es dígito para nacidos antes de 2000 y letra desde 2000; si
 * esa regla da una edad fuera de lo razonable (10 a 90 años), se usa el otro siglo.
 */
export function fechaDesdeCurp(curp: string, hoy = new Date()): string | null {
  if (!REGEX_CURP.test(curp)) return null;
  const aa = Number(curp.slice(4, 6));
  const mmdd = `${curp.slice(6, 8)}-${curp.slice(8, 10)}`;
  const valida = (anio: number) => {
    const f = `${anio}-${mmdd}`;
    const d = new Date(`${f}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f ? f : null;
  };
  const edad = (anio: number) => hoy.getUTCFullYear() - anio;
  const oficial = /[0-9]/.test(curp[16]) ? 1900 + aa : 2000 + aa;
  const otro = oficial < 2000 ? 2000 + aa : 1900 + aa;
  const anio = edad(oficial) >= 10 && edad(oficial) <= 90 ? oficial : edad(otro) >= 10 && edad(otro) <= 90 ? otro : oficial;
  return valida(anio);
}

export type AcademicosLeidos = {
  matricula?: string;
  carrera?: string;
  grupo?: string;
  semestre?: string;
  periodoAcademico?: string;
};

export type DestinoAcademico = {
  matricula: string;
  carrera: string;
  claveGrupo: string;
  semestre: number;
  periodo: { clave: string; nombre: string };
};

export type Bloqueo = { campo: "matricula" | "grupoPeriodoId"; mensaje: string };
export type Aviso = { campo: string; mensaje: string };

/**
 * Regla del diseño: una matrícula o un periodo distintos bloquean el guardado
 * hacia esa inscripción; carrera, grupo y semestre distintos se señalan para
 * revisión. Un archivo no reasigna al alumno por sí solo: para cambiar la
 * matrícula o el grupo el tutor debe habilitar la modificación académica.
 */
export function cotejarConPadron(leidos: AcademicosLeidos, destino: DestinoAcademico): { bloqueos: Bloqueo[]; avisos: Aviso[] } {
  const bloqueos: Bloqueo[] = [];
  const avisos: Aviso[] = [];
  if (leidos.matricula && !mismaMatricula(leidos.matricula, destino.matricula)) {
    bloqueos.push({
      campo: "matricula",
      mensaje: `La matrícula del documento (${leidos.matricula}) no coincide con la del alumno (${destino.matricula}).`,
    });
  }
  if (leidos.periodoAcademico) {
    const r = cotejarPeriodo(leidos.periodoAcademico, destino.periodo);
    if (r === "distinto") {
      bloqueos.push({
        campo: "grupoPeriodoId",
        mensaje: `El periodo del documento (${leidos.periodoAcademico}) no coincide con el de la inscripción (${destino.periodo.nombre}).`,
      });
    } else if (r === "dudoso") {
      avisos.push({ campo: "periodoAcademico", mensaje: `No se pudo interpretar el periodo del documento (${leidos.periodoAcademico}).` });
    }
  }
  if (leidos.carrera && !coincideCarrera(leidos.carrera, destino.carrera)) {
    avisos.push({ campo: "carrera", mensaje: `La carrera del documento (${leidos.carrera}) es distinta a la registrada.` });
  }
  if (leidos.grupo && !coincideGrupo(leidos.grupo, destino.claveGrupo, destino.semestre)) {
    avisos.push({ campo: "grupo", mensaje: `El grupo del documento (${leidos.grupo}) es distinto al registrado.` });
  }
  if (leidos.semestre && !coincideSemestre(leidos.semestre, destino.semestre)) {
    avisos.push({ campo: "semestre", mensaje: `El semestre del documento (${leidos.semestre}) es distinto al registrado.` });
  }
  return { bloqueos, avisos };
}
