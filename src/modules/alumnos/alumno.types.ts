/** Contratos de lectura del módulo Alumnos (diseño técnico, sección 3). */
export type PeriodoResumen = {
  id: string;
  clave: string;
  nombre: string;
  inicio: string;
  fin: string;
};

export type GrupoResumen = {
  id: string;
  periodoId: string;
  claveGrupo: string;
  carrera: string;
  semestre: number;
  etiqueta: string; // "7.º A"
};

export type AlumnoResumen = {
  alumnoId: string;
  alumnoPeriodoId: string;
  periodoId: string;
  matricula: string;
  nombreCompleto: string;
  grupo: string;
};

export type AlumnoPeriodoResumen = AlumnoResumen & {
  grupoPeriodoId: string;
  carrera: string;
  semestre: number;
  claveGrupo: string;
  correo: string | null;
  telefono: string | null;
  versionAlumno: number;
  periodo: PeriodoResumen;
};

export type Pagina<T> = { items: T[]; siguienteCursor: string | null };

export function etiquetaGrupo(semestre: number, claveGrupo: string) {
  return `${semestre}.º ${claveGrupo}`;
}

/** Nombres de carrera para mostrar. La base guarda la clave (ej. ISC). */
const CARRERAS: Record<string, string> = {
  ISC: "Ingeniería en Sistemas Computacionales",
};

export function nombreCarrera(clave: string) {
  return CARRERAS[clave.toUpperCase()] ?? clave;
}

export function normalizarMatricula(valor: string) {
  return valor.trim().toUpperCase();
}
