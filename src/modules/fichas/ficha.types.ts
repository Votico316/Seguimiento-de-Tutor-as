/** Contratos del módulo Ficha (HU-02). */
export type ArchivoFichaResumen = {
  id: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  creadoEn: string;
};

export type FichaDetalle = {
  alumnoPeriodoId: string;
  alumnoId: string;
  // Datos del alumno
  matricula: string;
  nombreCompleto: string;
  correo: string | null;
  telefono: string | null;
  curp: string | null;
  domicilio: string | null;
  fechaNacimiento: string | null;
  versionAlumno: number;
  // Datos académicos (del padrón)
  grupoPeriodoId: string;
  carrera: string;
  semestre: number;
  claveGrupo: string;
  grupo: string;
  periodoId: string;
  periodoClave: string;
  periodoNombre: string;
  // Ficha
  fichaId: string | null;
  promedioAnterior: number | null;
  versionFicha: number | null;
  actualizadaEn: string | null;
  actualizadaPorMi: boolean;
  archivo: ArchivoFichaResumen | null;
};
