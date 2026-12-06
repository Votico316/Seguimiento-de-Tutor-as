"use client";

import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Download, FileUp, RefreshCw, UserPlus } from "lucide-react";
import { SelectorAlumno, type OpcionAlumno } from "@/modules/alumnos/SelectorAlumno";
import { clienteNavegador } from "@/shared/auth/supabase-browser";
import type { Resultado } from "@/shared/errores/resultado";
import { useAviso } from "@/shared/ui/aviso-flotante";
import { Boton, BotonEnlace } from "@/shared/ui/boton";
import { Campo, Campos, Entrada, PiePanel, Selector } from "@/shared/ui/campos";
import { cn } from "@/shared/ui/cn";
import { Aviso, Marca } from "@/shared/ui/elementos";
import { Separador, TarjetaFormulario } from "@/shared/ui/tarjeta";
import { guardarFichaAccion, registrarAlumnoAccion } from "./ficha.actions";
import { cotejarConPadron, fechaDesdeCurp } from "./ficha.cotejo";
import { altaSchema, fichaSchema, type BorradorFicha } from "./ficha.schema";
import type { FichaDetalle } from "./ficha.types";

export type OpcionGrupo = { id: string; etiqueta: string; carrera: string; claveCarrera: string; claveGrupo: string; semestre: number };

type Valores = {
  alumnoPeriodoId: string;
  nombreCompleto: string;
  correo: string;
  telefono: string;
  curp: string;
  domicilio: string;
  fechaNacimiento: string;
  promedioAnterior: string;
  versionAlumno: number;
  versionFicha: number | null;
  objectKey: string | null;
  nombreOriginal: string | null;
  modificarAcademicos: boolean;
  matricula: string;
  grupoPeriodoId: string;
};

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const TAMANO_MAXIMO = 10 * 1024 * 1024;

function nuevoUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const CAMPOS_DOCUMENTO = ["nombreCompleto", "correo", "telefono", "curp", "domicilio", "fechaNacimiento", "promedioAnterior"] as const;

/**
 * Ficha de identificación (HU-02). Un solo formulario para la captura manual
 * y para la importación de PDF o DOCX: el documento rellena los campos, el
 * tutor revisa y confirma, y el guardado pasa por la misma operación.
 * modo "alta": registra a un alumno nuevo en un grupo del periodo actual.
 */
export function FichaForm({
  modo,
  opciones,
  ficha,
  grupos,
  grupoInicial,
  periodo,
}: {
  modo: "edicion" | "alta";
  opciones: OpcionAlumno[];
  ficha: FichaDetalle | null;
  grupos: OpcionGrupo[];
  grupoInicial: string;
  periodo: { clave: string; nombre: string } | null;
}) {
  const alta = modo === "alta";
  const router = useRouter();
  const aviso = useAviso();
  const original = {
    matricula: ficha?.matricula ?? "",
    grupoPeriodoId: ficha?.grupoPeriodoId ?? grupoInicial,
  };
  const form = useForm<Valores>({
    resolver: zodResolver((alta ? altaSchema : fichaSchema) as never) as never,
    defaultValues: {
      alumnoPeriodoId: ficha?.alumnoPeriodoId ?? "",
      nombreCompleto: ficha?.nombreCompleto ?? "",
      correo: ficha?.correo ?? "",
      telefono: ficha?.telefono ?? "",
      curp: ficha?.curp ?? "",
      domicilio: ficha?.domicilio ?? "",
      fechaNacimiento: ficha?.fechaNacimiento ?? "",
      promedioAnterior: ficha?.promedioAnterior != null ? String(ficha.promedioAnterior) : "",
      versionAlumno: ficha?.versionAlumno ?? 0,
      versionFicha: ficha?.versionFicha ?? null,
      objectKey: null,
      nombreOriginal: null,
      modificarAcademicos: false,
      matricula: original.matricula,
      grupoPeriodoId: original.grupoPeriodoId,
    },
  });
  const { register, formState, setValue, watch, setError, clearErrors } = form;
  const e = formState.errors;

  const [archivo, setArchivo] = useState<File | null>(null);
  const [borrador, setBorrador] = useState<BorradorFicha | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [analizando, setAnalizando] = useState(false);
  const [detectados, setDetectados] = useState<Set<string>>(new Set());
  const [error, setErrorGeneral] = useState<string | null>(null);
  const [conflicto, setConflicto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const subido = useRef<{ alumnoPeriodoId: string; objectKey: string } | null>(null);
  const entradaArchivo = useRef<HTMLInputElement>(null);

  const modificar = watch("modificarAcademicos");
  const matricula = watch("matricula");
  const grupoId = watch("grupoPeriodoId");
  const curp = watch("curp");
  const grupo = grupos.find((g) => g.id === grupoId);
  // Sin alumno elegido, o con alumno pero sin la opción activada, la ficha es solo de consulta.
  const editables = alta || (!!ficha && modificar);

  // Cotejo del documento con el destino que quedaría al guardar.
  const bloqueos = useMemo(() => {
    if (!borrador || !grupo || !periodo) return [];
    return cotejarConPadron(
      { matricula: borrador.academicos.matricula, periodoAcademico: borrador.academicos.periodoAcademico },
      { matricula, carrera: grupo.claveCarrera, claveGrupo: grupo.claveGrupo, semestre: grupo.semestre, periodo },
    ).bloqueos;
  }, [borrador, grupo, periodo, matricula]);
  const bloqueoDe = (campo: string) => bloqueos.find((b) => b.campo === campo)?.mensaje;

  const incidenciaDe = (campo: string) => borrador?.incidencias.find((i) => i.campo === campo);
  function ayudaDe(campo: string): ReactNode {
    const inc = incidenciaDe(campo);
    if (inc?.tipo === "dudoso") return <span className="font-semibold text-[#8b4a16]">{inc.mensaje}</span>;
    if (detectados.has(campo)) return <span className="font-semibold text-[#176749]">Tomado del documento.</span>;
    return undefined;
  }

  function alternarModificacion(activo: boolean) {
    if (activo) return setValue("modificarAcademicos", true);
    // Al desactivarla se descartan los cambios sin guardar y el documento elegido.
    form.reset();
    clearErrors();
    setErrorGeneral(null);
    setConflicto(false);
    if (entradaArchivo.current) entradaArchivo.current.value = "";
    void seleccionarArchivo(null);
  }

  async function seleccionarArchivo(f: File | null) {
    setErrorArchivo(null);
    setBorrador(null);
    setDetectados(new Set());
    subido.current = null;
    setArchivo(null);
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!MIME[ext]) return setErrorArchivo("Selecciona un archivo PDF o Word (.docx).");
    if (f.size === 0 || f.size > TAMANO_MAXIMO) return setErrorArchivo("El archivo está vacío o supera 10 MiB.");
    setArchivo(f);
    setAnalizando(true);
    try {
      const datos = new FormData();
      datos.set("archivo", f);
      if (!alta && ficha) datos.set("alumnoPeriodoId", ficha.alumnoPeriodoId);
      const r = await fetch("/api/fichas/importacion", { method: "POST", body: datos });
      const cuerpo = await r.json().catch(() => null);
      if (!r.ok) {
        if (r.status === 401) router.push("/iniciar-sesion?siguiente=/fichas");
        setArchivo(null);
        return setErrorArchivo(cuerpo?.mensaje ?? "No se pudo leer el documento.");
      }
      const b = cuerpo as BorradorFicha;
      const nuevos = new Set<string>();
      for (const campo of CAMPOS_DOCUMENTO) {
        const valor = b.valores[campo];
        if (valor) {
          setValue(campo, valor, { shouldDirty: true, shouldValidate: true });
          nuevos.add(campo);
        }
      }
      if (alta) {
        if (b.academicos.matricula) {
          setValue("matricula", b.academicos.matricula, { shouldDirty: true, shouldValidate: true });
          nuevos.add("matricula");
        }
        if (b.grupoSugeridoId) {
          setValue("grupoPeriodoId", b.grupoSugeridoId, { shouldDirty: true });
          nuevos.add("grupoPeriodoId");
        }
      }
      setDetectados(nuevos);
      setBorrador(b);
    } catch {
      setArchivo(null);
      setErrorArchivo("No se pudo contactar al servidor. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setAnalizando(false);
    }
  }

  /** Sube el documento a Storage privado en la carpeta de la inscripción. */
  async function subir(alumnoPeriodoId: string): Promise<string> {
    if (subido.current?.alumnoPeriodoId === alumnoPeriodoId) return subido.current.objectKey;
    const ext = archivo!.name.split(".").pop()!.toLowerCase();
    const objectKey = `${alumnoPeriodoId}/${nuevoUuid()}.${ext}`;
    const { error: e } = await clienteNavegador().storage.from("fichas").upload(objectKey, archivo!, {
      contentType: MIME[ext],
      upsert: false,
    });
    if (e) throw new Error("No se pudo subir el documento. Intenta de nuevo.");
    subido.current = { alumnoPeriodoId, objectKey };
    return objectKey;
  }

  function mostrarError<T>(r: Extract<Resultado<T>, { ok: false }>) {
    if (r.codigo === "SIN_SESION") {
      router.push("/iniciar-sesion?siguiente=/fichas");
      return;
    }
    for (const [campo, mensaje] of Object.entries(r.campos ?? {})) setError(campo as Path<Valores>, { type: "server", message: mensaje });
    setErrorGeneral(r.mensaje);
    setConflicto(r.codigo === "CONFLICTO" && !alta);
  }

  const enviar = form.handleSubmit((valores) => {
    setErrorGeneral(null);
    setConflicto(false);
    if (bloqueos.length) return setErrorGeneral(`${bloqueos[0].mensaje} Selecciona el alumno correcto o sube otro documento.`);
    iniciar(async () => {
      try {
        if (!alta) {
          const objectKey = archivo ? await subir(valores.alumnoPeriodoId) : null;
          const r = await guardarFichaAccion({ ...valores, objectKey, nombreOriginal: archivo ? archivo.name : null });
          if (!r.ok) return mostrarError(r);
          aviso(r.mensaje ?? "Ficha guardada.");
          router.refresh();
          return;
        }
        const r = await registrarAlumnoAccion(valores);
        if (!r.ok) return mostrarError(r);
        const nuevo = r.datos;
        let mensaje = nuevo.alumnoExistente
          ? "La matrícula ya existía: se inscribió al alumno en el grupo y se actualizaron sus datos."
          : "Alumno registrado.";
        if (archivo) {
          try {
            const objectKey = await subir(nuevo.alumnoPeriodoId);
            const a = await guardarFichaAccion({
              ...valores,
              alumnoPeriodoId: nuevo.alumnoPeriodoId,
              versionAlumno: nuevo.versionAlumno,
              versionFicha: nuevo.versionFicha,
              modificarAcademicos: false,
              objectKey,
              nombreOriginal: archivo.name,
            });
            if (!a.ok) mensaje += ` No se pudo adjuntar el documento: ${a.mensaje} Vuelve a subirlo desde la ficha.`;
          } catch (x) {
            mensaje += ` ${x instanceof Error ? x.message : "No se pudo adjuntar el documento."} Vuelve a subirlo desde la ficha.`;
          }
        }
        aviso(mensaje);
        router.replace(`/fichas?alumno=${nuevo.alumnoPeriodoId}`, { scroll: false });
        router.refresh();
      } catch (x) {
        setErrorGeneral(x instanceof Error ? x.message : "No se pudo contactar al servidor. Revisa tu conexión e intenta de nuevo.");
      }
    });
  });

  const sinGrupos = grupos.length === 0;
  const fechaCurp = curp && !watch("fechaNacimiento") ? fechaDesdeCurp(curp.toUpperCase()) : null;

  return (
    <TarjetaFormulario>
      <form onSubmit={enviar} noValidate>
        {alta ? (
          <>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="!mb-0">Alumno nuevo</h2>
              <BotonEnlace variante="texto" href="/fichas">
                Volver a mis alumnos
              </BotonEnlace>
            </div>
            <p className="mb-[15px] text-[13px] text-muted">
              Sube su ficha para llenar los datos o captúralos a mano. Si la matrícula ya existe (un alumno que se reinscribe), se inscribe al mismo alumno en el grupo elegido.
            </p>
            <Separador />
          </>
        ) : (
          <>
            <div className="mb-[13px] flex flex-wrap items-center justify-between gap-2">
              <h2 className="!mb-0">Alumno tutorado</h2>
              {!sinGrupos ? (
                <BotonEnlace variante="texto" href="/fichas?nuevo=1">
                  <UserPlus aria-hidden="true" />
                  Registrar alumno nuevo
                </BotonEnlace>
              ) : null}
            </div>
            <Campos>
              <Campo etiqueta="Seleccionar alumno" htmlFor="alumnoPeriodoId" completo>
                <SelectorAlumno id="alumnoPeriodoId" opciones={opciones} value={ficha?.alumnoPeriodoId ?? ""} />
              </Campo>
            </Campos>
            {ficha ? (
              <label className="mt-[13px] flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-field px-3.5 py-3 text-[13px]">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--color-brand)]"
                  checked={modificar}
                  onChange={(ev) => alternarModificacion(ev.target.checked)}
                />
                <span>
                  <b className="block">Habilitar modificación de datos</b>
                  <span className="text-muted">
                    Actívalo para actualizar los datos del alumno o volver a subir su ficha. Carrera y semestre se toman del grupo, y el cambio de grupo es dentro del periodo actual.
                  </span>
                </span>
              </label>
            ) : (
              <p className="mt-2 text-[13px] text-muted">Elige un alumno para consultar su ficha, o registra uno nuevo.</p>
            )}
            <Separador />
          </>
        )}

        <h2>Datos generales</h2>
        <Campos>
          <Campo etiqueta="Nombre completo *" htmlFor="nombreCompleto" completo error={e.nombreCompleto?.message} ayuda={ayudaDe("nombreCompleto")}>
            <Entrada id="nombreCompleto" placeholder="Nombre(s) y apellidos" autoComplete="off" readOnly={!editables} {...register("nombreCompleto")} aria-invalid={!!e.nombreCompleto} />
          </Campo>
          <Campo etiqueta="Correo electrónico" htmlFor="correo" error={e.correo?.message} ayuda={ayudaDe("correo")}>
            <Entrada id="correo" type="email" placeholder="Correo" autoComplete="off" readOnly={!editables} {...register("correo")} aria-invalid={!!e.correo} />
          </Campo>
          <Campo etiqueta="Teléfono" htmlFor="telefono" error={e.telefono?.message} ayuda={ayudaDe("telefono")}>
            <Entrada id="telefono" type="tel" placeholder="Teléfono de contacto" autoComplete="off" readOnly={!editables} {...register("telefono")} aria-invalid={!!e.telefono} />
          </Campo>
          <Campo etiqueta="CURP · opcional" htmlFor="curp" error={e.curp?.message} ayuda={ayudaDe("curp")}>
            <Entrada id="curp" placeholder="Escriba la CURP" maxLength={18} className="uppercase" autoComplete="off" readOnly={!editables} {...register("curp")} aria-invalid={!!e.curp} />
          </Campo>
          <Campo
            etiqueta="Fecha de nacimiento · opcional"
            htmlFor="fechaNacimiento"
            error={e.fechaNacimiento?.message}
            ayuda={
              ayudaDe("fechaNacimiento") ??
              (fechaCurp && editables ? (
                <button type="button" className="font-semibold text-brand hover:underline" onClick={() => setValue("fechaNacimiento", fechaCurp, { shouldDirty: true })}>
                  Usar la fecha de la CURP
                </button>
              ) : undefined)
            }
          >
            <Entrada id="fechaNacimiento" type="date" readOnly={!editables} {...register("fechaNacimiento")} aria-invalid={!!e.fechaNacimiento} />
          </Campo>
          <Campo etiqueta="Domicilio · opcional" htmlFor="domicilio" completo error={e.domicilio?.message} ayuda={ayudaDe("domicilio")}>
            <Entrada id="domicilio" placeholder="Calle, número, colonia y municipio" autoComplete="off" readOnly={!editables} {...register("domicilio")} aria-invalid={!!e.domicilio} />
          </Campo>
        </Campos>

        <Separador />
        <h2>Datos académicos</h2>
        <Campos>
          <Campo
            etiqueta="Número de control o matrícula *"
            htmlFor="matricula"
            error={e.matricula?.message ?? bloqueoDe("matricula")}
            ayuda={alta ? ayudaDe("matricula") : undefined}
          >
            <Entrada
              id="matricula"
              placeholder="Número de control"
              autoComplete="off"
              className="uppercase"
              readOnly={!editables}
              {...register("matricula")}
              aria-invalid={!!e.matricula || !!bloqueoDe("matricula")}
            />
          </Campo>
          <Campo
            etiqueta="Grupo *"
            htmlFor="grupoPeriodoId"
            error={e.grupoPeriodoId?.message ?? bloqueoDe("grupoPeriodoId")}
            ayuda={alta && detectados.has("grupoPeriodoId") ? <span className="font-semibold text-[#176749]">Elegido según el documento.</span> : undefined}
          >
            {editables ? (
              <Selector id="grupoPeriodoId" disabled={sinGrupos} {...register("grupoPeriodoId")} aria-invalid={!!e.grupoPeriodoId}>
                {grupos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.etiqueta}
                  </option>
                ))}
              </Selector>
            ) : (
              <>
                <Entrada id="grupoPeriodoId" value={grupo?.etiqueta ?? ficha?.grupo ?? ""} readOnly />
                <input type="hidden" {...register("grupoPeriodoId")} />
              </>
            )}
          </Campo>
          <Campo etiqueta="Carrera *" htmlFor="carrera">
            <Entrada id="carrera" value={grupo?.carrera ?? (ficha ? ficha.carrera : "")} readOnly />
          </Campo>
          <Campo etiqueta="Semestre *" htmlFor="semestre">
            <Entrada id="semestre" value={grupo ? `${grupo.semestre}.º semestre` : ficha ? `${ficha.semestre}.º semestre` : ""} readOnly />
          </Campo>
          <Campo etiqueta="Periodo académico *" htmlFor="periodo">
            <Entrada id="periodo" value={ficha?.periodoNombre ?? periodo?.nombre ?? ""} readOnly />
          </Campo>
          <Campo etiqueta="Promedio anterior · si aplica" htmlFor="promedioAnterior" error={e.promedioAnterior?.message} ayuda={ayudaDe("promedioAnterior")}>
            <Entrada id="promedioAnterior" inputMode="decimal" placeholder="Escriba el promedio" readOnly={!editables} {...register("promedioAnterior")} aria-invalid={!!e.promedioAnterior} />
          </Campo>
        </Campos>

        <Separador />
        <h2>Documento de identificación</h2>
        <label
          className={cn(
            "flex min-h-[74px] items-center gap-3 rounded-xl border border-dashed border-[#c5cef8] bg-[#f8f9ff] px-4 py-3",
            editables ? "cursor-pointer hover:bg-[#f1f3ff]" : "cursor-not-allowed opacity-60",
            analizando && "cursor-wait opacity-70",
          )}
        >
          <Marca icono={FileUp} mini />
          <span className="min-w-0">
            <b className="block truncate text-sm">{archivo ? archivo.name : "Seleccionar archivo"}</b>
            <small className="block text-[12px] text-muted">
              {analizando
                ? "Leyendo el documento…"
                : editables
                  ? "PDF o Word (.docx), máximo 10 MiB. Los datos del documento llenan el formulario para que los revises."
                  : ficha
                    ? "Habilita la modificación de datos para subir o reemplazar el documento."
                    : "Elige un alumno o registra uno nuevo para subir su ficha."}
            </small>
          </span>
          <input
            ref={entradaArchivo}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            disabled={!editables || analizando || pendiente}
            onChange={(ev) => void seleccionarArchivo(ev.target.files?.[0] ?? null)}
          />
        </label>
        {ficha?.archivo && ficha.fichaId && !archivo ? (
          <p className="mt-2 text-[13px] text-muted">
            Documento actual:{" "}
            <a className="inline-flex items-center gap-1 font-bold text-brand hover:underline" href={`/api/fichas/${ficha.fichaId}/archivo`}>
              <Download className="size-[14px]" aria-hidden="true" />
              {ficha.archivo.nombreOriginal}
            </a>
            . Si subes otro, reemplaza al actual al guardar.
          </p>
        ) : null}
        {errorArchivo ? (
          <Aviso tono="error" className="mt-3">
            {errorArchivo}
          </Aviso>
        ) : null}
        {borrador ? <ResumenImportacion borrador={borrador} detectados={detectados.size} alta={alta} /> : null}
        {archivo && borrador ? (
          <button
            type="button"
            className="mt-2 text-[13px] font-semibold text-muted hover:underline"
            onClick={() => {
              if (entradaArchivo.current) entradaArchivo.current.value = "";
              void seleccionarArchivo(null);
            }}
          >
            Quitar documento
          </button>
        ) : null}
        {bloqueos.length ? (
          <Aviso tono="error" className="mt-3">
            {bloqueos.map((b) => (
              <span key={b.campo} className="block">
                {b.mensaje}
              </span>
            ))}
            <span className="mt-1 block">
              {alta
                ? "Corrige la matrícula o el grupo, o sube el documento correcto."
                : "Selecciona el alumno correcto o sube otro documento. Si la matrícula o el grupo cambiaron, corrígelos en los datos académicos."}
            </span>
          </Aviso>
        ) : null}

        {sinGrupos ? (
          <Aviso tono="advertencia" className="mt-4">
            No tienes grupos asignados en el periodo actual.
          </Aviso>
        ) : null}
        {error ? (
          <Aviso tono="error" className="mt-4">
            {error}
            {conflicto ? (
              <button type="button" className="mt-2 flex items-center gap-1.5 font-bold underline" onClick={() => router.refresh()}>
                <RefreshCw className="size-[14px]" aria-hidden="true" />
                Cargar la versión actual
              </button>
            ) : null}
          </Aviso>
        ) : null}
        <PiePanel>
          <BotonEnlace variante="secundario" href="/inicio">
            Volver
          </BotonEnlace>
          <Boton type="submit" disabled={pendiente || analizando || sinGrupos || (!alta && (!ficha || !modificar)) || bloqueos.length > 0}>
            <Check aria-hidden="true" />
            {pendiente ? "Guardando…" : alta ? "Registrar alumno" : "Guardar ficha"}
          </Boton>
        </PiePanel>
      </form>
    </TarjetaFormulario>
  );
}

function ResumenImportacion({ borrador, detectados, alta }: { borrador: BorradorFicha; detectados: number; alta: boolean }) {
  if (borrador.sinTexto) {
    return (
      <Aviso tono="advertencia" className="mt-3">
        El PDF no tiene texto seleccionable (parece escaneado o una imagen). El archivo se adjuntará al guardar, pero los datos se capturan a mano.
      </Aviso>
    );
  }
  const dudosos = borrador.incidencias.filter((i) => i.tipo === "dudoso");
  const ausentes = borrador.incidencias.filter((i) => i.tipo === "ausente");
  const a = borrador.academicos;
  return (
    <Aviso tono={dudosos.length || ausentes.length ? "advertencia" : "exito"} className="mt-3">
      <b className="block">
        {detectados ? `Se llenaron ${detectados} campos con el documento. Revísalos antes de guardar.` : "No se encontraron datos para llenar en el documento."}
      </b>
      {!alta && (a.matricula || a.grupo || a.periodoAcademico) ? (
        <span className="mt-1 block">
          Datos académicos del documento: {[a.matricula, a.carrera, a.grupo && `grupo ${a.grupo}`, a.semestre && `semestre ${a.semestre}`, a.periodoAcademico].filter(Boolean).join(" · ")}.
        </span>
      ) : null}
      {dudosos.map((i) => (
        <span key={i.campo + i.mensaje} className="mt-1 block">
          Revisa: {i.mensaje}
        </span>
      ))}
      {ausentes.length ? <span className="mt-1 block">Faltan en el documento: {ausentes.map((i) => i.mensaje.replace(" no se encontró en el documento.", "")).join(", ")}.</span> : null}
      <span className="mt-1 block text-[12px] opacity-80">Los datos que no vienen en el documento conservan su valor actual.</span>
    </Aviso>
  );
}
