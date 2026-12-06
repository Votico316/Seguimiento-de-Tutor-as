/**
 * Fecha institucional (diseño técnico, convenciones compartidas).
 * Fechas académicas: "YYYY-MM-DD". Atenciones: ISO 8601 con desplazamiento.
 * Zona: America/Mexico_City.
 */
export const ZONA_INSTITUCIONAL = "America/Mexico_City";

export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MESES_LARGOS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function esFechaValida(valor: string): boolean {
  if (!RE_FECHA.test(valor)) return false;
  const [a, m, d] = valor.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

export function esHoraValida(valor: string): boolean {
  return RE_HORA.test(valor);
}

function partesEnZona(instante: Date) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_INSTITUCIONAL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "00";
  return { fecha: `${v("year")}-${v("month")}-${v("day")}`, hora: `${v("hour")}:${v("minute")}`, seg: v("second") };
}

/** Día de hoy en la zona institucional. */
export function hoyInstitucional(): string {
  return partesEnZona(new Date()).fecha;
}

export function horaActualInstitucional(): string {
  return partesEnZona(new Date()).hora;
}

/** Desplazamiento (minutos) de la zona institucional en un instante. */
function desplazamientoMinutos(instante: Date): number {
  const p = partesEnZona(instante);
  const [a, m, d] = p.fecha.split("-").map(Number);
  const [h, mi] = p.hora.split(":").map(Number);
  const comoUtc = Date.UTC(a, m - 1, d, h, mi, Number(p.seg));
  return Math.round((comoUtc - instante.getTime()) / 60000);
}

function formatoDesplazamiento(min: number) {
  const signo = min <= 0 ? "-" : "+";
  const abs = Math.abs(min);
  return `${signo}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** Une fecha y hora de pared institucionales en ISO 8601 con desplazamiento. */
export function combinarFechaHora(fecha: string, hora: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const [h, mi] = hora.split(":").map(Number);
  const supuesto = Date.UTC(a, m - 1, d, h, mi);
  let min = desplazamientoMinutos(new Date(supuesto));
  min = desplazamientoMinutos(new Date(supuesto - min * 60000));
  return `${fecha}T${hora}:00${formatoDesplazamiento(min)}`;
}

/** Instante ISO del comienzo del día institucional. */
export function inicioDia(fecha: string): string {
  return combinarFechaHora(fecha, "00:00");
}

export function diaSiguiente(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Fecha y hora institucionales de un instante ISO. */
export function partesInstitucionales(iso: string) {
  const p = partesEnZona(new Date(iso));
  return { fecha: p.fecha, hora: p.hora };
}

/** "2026-09-17" → "17 sep 2026" */
export function formatoFecha(fecha: string | null | undefined): string {
  if (!fecha || !RE_FECHA.test(fecha.slice(0, 10))) return "—";
  const [a, m, d] = fecha.slice(0, 10).split("-");
  return `${d} ${MESES[Number(m) - 1]} ${a}`;
}

/** Instante ISO → "17 sep 2026 · 10:30" en zona institucional. */
export function formatoFechaHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  const p = partesInstitucionales(iso);
  return `${formatoFecha(p.fecha)} · ${p.hora}`;
}

/** Periodo con nombre corto: "Agosto–Diciembre 2026" → "Ago–Dic 2026" */
export function nombreCortoPeriodo(nombre: string): string {
  return nombre.replace(/(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre)/g, (m) =>
    m.slice(0, 3),
  );
}

export function mesDe(fecha: string): string {
  return fecha.slice(0, 7);
}

export function rangoMes(mes: string): { desde: string; hasta: string } {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

export function desplazarMes(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + delta, 1));
  return f.toISOString().slice(0, 7);
}
