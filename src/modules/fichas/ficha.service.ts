import "server-only";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { normalizarMatricula, type GrupoResumen } from "@/modules/alumnos/alumno.types";
import type { Ambito } from "@/modules/alumnos/ambito.service";
import { leerArchivo, TAMANO_MAXIMO } from "@/shared/archivos/almacen";
import { erroresPorCampo } from "@/shared/datos/esquemas";
import { desdePostgrest, ErrorAplicacion } from "@/shared/errores/errores";
import { detectarTipo, extraerFicha, type Extraccion } from "./extractor-ficha";
import {
  coincideGrupo,
  cotejarConPadron,
  cotejarPeriodo,
  fechaDesdeCurp,
  REGEX_CORREO,
  REGEX_CURP,
  type AcademicosLeidos,
  type DestinoAcademico,
} from "./ficha.cotejo";
import { obtenerFichaPorInscripcion } from "./ficha.repository";
import { altaSchema, fichaSchema, type BorradorFicha } from "./ficha.schema";
import type { FichaDetalle } from "./ficha.types";

const NULO = null as unknown as string; // los argumentos opcionales de la RPC aceptan NULL

/** ServicioFicha.obtenerFicha */
export async function obtenerFicha(tutor: TutorActual, alumnoPeriodoId: string): Promise<FichaDetalle> {
  const ficha = await obtenerFichaPorInscripcion(tutor.supabase, alumnoPeriodoId, tutor.id);
  if (!ficha) throw new ErrorAplicacion("NO_ENCONTRADO");
  return ficha;
}

const RUTA_VALIDA = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|docx)$/i;

function validarRuta(alumnoPeriodoId: string, objectKey: string) {
  if (!RUTA_VALIDA.test(objectKey) || objectKey.split("/")[0] !== alumnoPeriodoId) {
    throw new ErrorAplicacion("VALIDACION", "El archivo debe estar en la carpeta de esta inscripción.");
  }
}

/** Verifica tipo real y tamaño del documento y extrae sus valores. */
async function analizar(contenido: Buffer, extensionEsperada?: string): Promise<Extraccion> {
  if (contenido.length === 0 || contenido.length > TAMANO_MAXIMO) {
    throw new ErrorAplicacion("VALIDACION", "El archivo está vacío o supera 10 MiB.");
  }
  const tipo = detectarTipo(contenido);
  if (tipo === "doc") {
    throw new ErrorAplicacion("VALIDACION", "El formato .doc de Word antiguo no es compatible. Guarda el archivo como .docx o PDF.");
  }
  if (!tipo || (extensionEsperada && extensionEsperada !== tipo)) {
    throw new ErrorAplicacion("VALIDACION", "El archivo debe ser PDF o Word (.docx).");
  }
  try {
    return await extraerFicha(contenido, tipo);
  } catch (e) {
    console.error("[AWGST] Extracción de ficha", e instanceof Error ? e.message : e);
    return { tipo, valores: {}, sinTexto: tipo === "pdf" };
  }
}

function destinoDe(f: FichaDetalle, matricula = f.matricula): DestinoAcademico {
  return {
    matricula,
    carrera: f.carrera,
    claveGrupo: f.claveGrupo,
    semestre: f.semestre,
    periodo: { clave: f.periodoClave, nombre: f.periodoNombre },
  };
}

/** Grupo del periodo actual que coincide con grupo, semestre y periodo del documento. */
function sugerirGrupo(ambito: Ambito, leidos: AcademicosLeidos): string | null {
  if (!ambito.periodo || !leidos.grupo) return null;
  if (leidos.periodoAcademico && cotejarPeriodo(leidos.periodoAcademico, ambito.periodo) === "distinto") return null;
  const semestre = Number(leidos.semestre?.match(/\d+/)?.[0]);
  const candidatos = ambito.grupos.filter(
    (g) => coincideGrupo(leidos.grupo!, g.claveGrupo, g.semestre) && (!semestre || g.semestre === semestre),
  );
  return candidatos.length === 1 ? candidatos[0].id : null;
}

/**
 * ServicioFicha.prepararImportacion: convierte el documento en un borrador
 * para revisión. No escribe nada (ni en la base ni en Storage). Si se indica
 * la inscripción, coteja los datos académicos con ella.
 */
export async function prepararImportacion(
  tutor: TutorActual,
  ambito: Ambito,
  { contenido, nombreOriginal, alumnoPeriodoId }: { contenido: Buffer; nombreOriginal: string; alumnoPeriodoId?: string },
): Promise<BorradorFicha> {
  const ficha = alumnoPeriodoId ? await obtenerFicha(tutor, alumnoPeriodoId) : null;
  const ext = await analizar(contenido, nombreOriginal.split(".").pop()?.toLowerCase());
  const v = ext.valores;
  const incidencias: BorradorFicha["incidencias"] = [];
  const valores: BorradorFicha["valores"] = {};

  if (v.nombreCompleto) valores.nombreCompleto = v.nombreCompleto;
  if (v.correo) {
    valores.correo = v.correo.replace(/\s+/g, "");
    if (!REGEX_CORREO.test(valores.correo)) incidencias.push({ campo: "correo", tipo: "dudoso", mensaje: "El correo no parece válido." });
  }
  if (v.telefono) {
    valores.telefono = v.telefono;
    if (v.telefono.replace(/\D/g, "").length < 7) incidencias.push({ campo: "telefono", tipo: "dudoso", mensaje: "El teléfono parece incompleto." });
  }
  if (v.curp) {
    valores.curp = v.curp.toUpperCase().replace(/\s+/g, "");
    if (!REGEX_CURP.test(valores.curp)) incidencias.push({ campo: "curp", tipo: "dudoso", mensaje: "La CURP no tiene el formato oficial." });
  }
  if (v.domicilio) valores.domicilio = v.domicilio;
  if (v.promedioAnterior) {
    const p = v.promedioAnterior.replace(",", ".").replace(/[^\d.]/g, "");
    valores.promedioAnterior = p;
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(p) || Number(p) > 100) {
      incidencias.push({ campo: "promedioAnterior", tipo: "dudoso", mensaje: "El promedio no es un número válido." });
    }
  }
  // La plantilla no incluye fecha de nacimiento; si falta, se propone la de la CURP.
  const curpValida = valores.curp && REGEX_CURP.test(valores.curp) ? valores.curp : null;
  const sugerida = curpValida && !ficha?.fechaNacimiento ? fechaDesdeCurp(curpValida) : null;
  if (sugerida) {
    valores.fechaNacimiento = sugerida;
    incidencias.push({ campo: "fechaNacimiento", tipo: "dudoso", mensaje: "Fecha calculada a partir de la CURP. Confírmala." });
  }

  const academicos: AcademicosLeidos = {
    matricula: v.matricula,
    carrera: v.carrera,
    grupo: v.grupo,
    semestre: v.semestre,
    periodoAcademico: v.periodoAcademico,
  };
  if (!ext.sinTexto) {
    const obligatorios = [
      ["nombreCompleto", "Nombre completo"],
      ["matricula", "Matrícula"],
      ["carrera", "Carrera"],
      ["grupo", "Grupo"],
      ["semestre", "Semestre"],
      ["periodoAcademico", "Periodo académico"],
    ] as const;
    for (const [campo, etiqueta] of obligatorios) {
      if (!v[campo]) incidencias.push({ campo, tipo: "ausente", mensaje: `${etiqueta} no se encontró en el documento.` });
    }
    if (ficha) for (const a of cotejarConPadron(academicos, destinoDe(ficha)).avisos) incidencias.push({ ...a, tipo: "dudoso" });
  }

  return {
    nombreOriginal: nombreOriginal.slice(0, 255),
    tipo: ext.tipo,
    sinTexto: ext.sinTexto,
    valores,
    academicos,
    documento: { tutor: v.tutor, fechaCaptura: v.fechaCaptura },
    grupoSugeridoId: ficha ? null : sugerirGrupo(ambito, academicos),
    incidencias,
  };
}

function grupoVigente(ambito: Ambito, grupoPeriodoId: string): GrupoResumen {
  const g = ambito.grupos.find((x) => x.id === grupoPeriodoId);
  if (!g) {
    throw new ErrorAplicacion("VALIDACION", "Selecciona uno de tus grupos del periodo actual.", {
      grupoPeriodoId: "Selecciona uno de tus grupos del periodo actual.",
    });
  }
  return g;
}

/**
 * ServicioFicha.guardarFicha: una sola operación (guardar_ficha) para captura
 * manual e importación. Revalida permisos, valores, el grupo destino y, si hay
 * documento, que su matrícula y periodo correspondan al destino final.
 */
export async function guardarFicha(tutor: TutorActual, ambito: Ambito, entrada: unknown) {
  const r = fichaSchema.safeParse(entrada);
  if (!r.success) throw new ErrorAplicacion("VALIDACION", "Revisa los campos marcados.", erroresPorCampo(r.error));
  const d = r.data;
  const actual = await obtenerFicha(tutor, d.alumnoPeriodoId);
  if (actual.periodoId !== ambito.periodo?.id) {
    throw new ErrorAplicacion("VALIDACION", "Solo se puede modificar la ficha de alumnos inscritos en el periodo actual.");
  }

  let matricula: string | undefined;
  let grupoPeriodoId: string | undefined;
  let destino = actual;
  if (d.modificarAcademicos) {
    const m = normalizarMatricula(d.matricula);
    if (m !== actual.matricula) matricula = m;
    if (d.grupoPeriodoId !== actual.grupoPeriodoId) {
      const g = grupoVigente(ambito, d.grupoPeriodoId);
      grupoPeriodoId = g.id;
      destino = { ...actual, carrera: g.carrera, claveGrupo: g.claveGrupo, semestre: g.semestre };
    }
  }

  if (d.objectKey) {
    validarRuta(d.alumnoPeriodoId, d.objectKey);
    const ext = await analizar(await leerArchivo(tutor.supabase, d.objectKey), d.objectKey.split(".").pop()?.toLowerCase());
    const leidos: AcademicosLeidos = { matricula: ext.valores.matricula, periodoAcademico: ext.valores.periodoAcademico };
    const { bloqueos } = cotejarConPadron(leidos, destinoDe(destino, matricula ?? actual.matricula));
    if (bloqueos.length) {
      throw new ErrorAplicacion(
        "VALIDACION",
        `${bloqueos[0].mensaje} Selecciona el alumno correcto o sube otro documento.`,
        Object.fromEntries(bloqueos.map((b) => [b.campo, b.mensaje])),
      );
    }
  }

  const { data, error } = await tutor.supabase.rpc("guardar_ficha", {
    p_alumno_periodo_id: d.alumnoPeriodoId,
    p_nombre_completo: d.nombreCompleto,
    p_correo: d.correo || NULO,
    p_telefono: d.telefono || NULO,
    p_curp: d.curp || NULO,
    p_domicilio: d.domicilio || NULO,
    p_fecha_nacimiento: d.fechaNacimiento || NULO,
    p_promedio_anterior: d.promedioAnterior ? Number(d.promedioAnterior.replace(",", ".")) : (null as unknown as number),
    p_version_alumno: d.versionAlumno,
    ...(d.versionFicha !== null ? { p_version_ficha: d.versionFicha } : {}),
    ...(d.objectKey ? { p_object_key: d.objectKey, p_nombre_original: d.nombreOriginal ?? undefined } : {}),
    // Solo se envían si cambiaron (propuesta 07); sin cambios es la llamada original de 12 parámetros.
    ...(matricula ? { p_matricula: matricula } : {}),
    ...(grupoPeriodoId ? { p_grupo_periodo_id: grupoPeriodoId } : {}),
  });
  if (error) {
    if (error.code === "PGRST202" && (matricula || grupoPeriodoId)) {
      throw new ErrorAplicacion("OPERACION_FALLIDA", "La base de datos todavía no permite modificar la matrícula o el grupo. Falta aplicar el cambio 07.");
    }
    if (error.code === "23505") throw new ErrorAplicacion("VALIDACION", "La matrícula o la CURP ya está registrada en otro alumno.");
    throw desdePostgrest(error);
  }
  const fila = data?.[0];
  return { fichaId: fila?.ficha_id ?? null, versionFicha: fila?.version_ficha ?? null, versionAlumno: fila?.version_alumno ?? null };
}

/**
 * ServicioFicha.registrarAlumno: alta de un alumno nuevo desde la ficha
 * (registrar_alumno_ficha, propuesta 08) en un grupo del periodo actual.
 * El documento se adjunta después con guardarFicha.
 */
export async function registrarAlumno(tutor: TutorActual, ambito: Ambito, entrada: unknown) {
  const r = altaSchema.safeParse(entrada);
  if (!r.success) throw new ErrorAplicacion("VALIDACION", "Revisa los campos marcados.", erroresPorCampo(r.error));
  const d = r.data;
  grupoVigente(ambito, d.grupoPeriodoId);
  const { data, error } = await tutor.supabase.rpc("registrar_alumno_ficha", {
    p_grupo_periodo_id: d.grupoPeriodoId,
    p_matricula: normalizarMatricula(d.matricula),
    p_nombre_completo: d.nombreCompleto,
    p_correo: d.correo || NULO,
    p_telefono: d.telefono || NULO,
    p_curp: d.curp || NULO,
    p_domicilio: d.domicilio || NULO,
    p_fecha_nacimiento: d.fechaNacimiento || NULO,
    p_promedio_anterior: d.promedioAnterior ? Number(d.promedioAnterior.replace(",", ".")) : (null as unknown as number),
  });
  if (error) {
    if (error.code === "PGRST202") {
      throw new ErrorAplicacion("OPERACION_FALLIDA", "La base de datos todavía no permite registrar alumnos desde la ficha. Falta aplicar el cambio 08.");
    }
    const e = desdePostgrest(error);
    if (e.codigo === "CONFLICTO") throw new ErrorAplicacion("CONFLICTO", e.message, { matricula: e.message });
    throw e;
  }
  const fila = data?.[0];
  if (!fila) throw new ErrorAplicacion("OPERACION_FALLIDA");
  return {
    alumnoPeriodoId: fila.alumno_periodo_id,
    versionAlumno: fila.version_alumno,
    versionFicha: fila.version_ficha,
    alumnoExistente: fila.alumno_existente,
  };
}
