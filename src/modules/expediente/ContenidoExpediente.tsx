import "server-only";
import Link from "next/link";
import { ContactRound, Download, FileText, HandHeart, ListChecks, MessagesSquare, Waypoints } from "lucide-react";
import type { TutorActual } from "@/modules/acceso/acceso.service";
import { nombreCarrera } from "@/modules/alumnos/alumno.types";
import { listarAtenciones } from "@/modules/atenciones/atencion.service";
import { etiquetaMotivo } from "@/modules/atenciones/atencion.schema";
import { DescargasCanalizacion } from "@/modules/canalizaciones/DescargasCanalizacion";
import { listarCanalizaciones } from "@/modules/canalizaciones/canalizacion.service";
import { etiquetaEstado } from "@/modules/canalizaciones/canalizacion.schema";
import { preguntasDe } from "@/modules/entrevistas/cuestionario";
import { listarEntrevistas } from "@/modules/entrevistas/entrevista.service";
import { HistorialSeguimientos } from "@/modules/seguimientos/HistorialSeguimientos";
import { listarSeguimientos } from "@/modules/seguimientos/seguimiento.service";
import { BotonEnlace } from "@/shared/ui/boton";
import { Avatar, Etiqueta, ListaDetalles } from "@/shared/ui/elementos";
import { Tabla } from "@/shared/ui/tabla";
import { formatoFecha, formatoFechaHora, nombreCortoPeriodo } from "@/shared/fechas/fechas";
import { ETIQUETA_TIPO } from "./consulta-actividades";
import { listarHistorial, type ExpedienteResumen } from "./expediente.service";
import type { Pestana } from "./PestanasExpediente";

type Params = Record<string, string | undefined>;

function Paginacion({ siguiente, href }: { siguiente: string | null; href: (cursor?: string) => string }) {
  return siguiente ? (
    <div className="mt-3 flex justify-end text-sm">
      <Link className="font-bold text-brand hover:underline" href={href(siguiente)} scroll={false}>
        Registros anteriores
      </Link>
    </div>
  ) : null;
}

/** Encabezado común de alumno (igual en ficha y expediente). */
export function EncabezadoAlumno({ exp }: { exp: ExpedienteResumen }) {
  const i = exp.inscripcion;
  return (
    <div className="mb-[15px] flex items-center gap-[13px]">
      <Avatar nombre={i.nombreCompleto} className="size-12 text-[15px]" />
      <div>
        <h2>{i.nombreCompleto}</h2>
        <small className="mt-[3px] block text-[13px] text-muted">
          {i.matricula} · {i.grupo} · {nombreCortoPeriodo(i.periodo.nombre)}
        </small>
      </div>
    </div>
  );
}

export async function ContenidoExpediente({
  tutor,
  exp,
  pestana,
  params,
  href,
  vigente,
}: {
  tutor: TutorActual;
  exp: ExpedienteResumen;
  pestana: Pestana;
  params: Params;
  href: (extra: Params) => string;
  /** La inscripción es del periodo actual (se puede registrar desde aquí). */
  vigente: boolean;
}) {
  const ap = exp.inscripcion.alumnoPeriodoId;
  const sel = `alumno=${ap}`;

  if (pestana === "ficha") {
    const f = exp.ficha;
    const i = exp.inscripcion;
    return (
      <>
        <EncabezadoAlumno exp={exp} />
        <ListaDetalles className="grid grid-cols-2 gap-x-4 max-[760px]:grid-cols-1">
          <div><dt>Carrera</dt><dd>{nombreCarrera(i.carrera)}</dd></div>
          <div><dt>Grupo y semestre</dt><dd>{i.grupo} · {i.semestre}.º semestre</dd></div>
          <div><dt>Periodo académico</dt><dd>{i.periodo.nombre}</dd></div>
          <div><dt>Estado de la ficha</dt><dd>{f?.fichaId ? <Etiqueta tono="green">Registrada</Etiqueta> : <Etiqueta tono="amber">Pendiente</Etiqueta>}</dd></div>
          <div><dt>Correo electrónico</dt><dd>{f?.correo || "—"}</dd></div>
          <div><dt>Teléfono</dt><dd>{f?.telefono || "—"}</dd></div>
          <div><dt>CURP</dt><dd>{f?.curp || "—"}</dd></div>
          <div><dt>Fecha de nacimiento</dt><dd>{formatoFecha(f?.fechaNacimiento)}</dd></div>
          <div className="col-span-full"><dt>Domicilio</dt><dd>{f?.domicilio || "—"}</dd></div>
          <div><dt>Promedio anterior</dt><dd>{f?.promedioAnterior ?? "—"}</dd></div>
          <div><dt>Última actualización</dt><dd>{f?.actualizadaEn ? formatoFechaHora(f.actualizadaEn) : "—"}</dd></div>
          <div className="col-span-full">
            <dt>Documento de la ficha</dt>
            <dd>
              {f?.archivo && f.fichaId ? (
                <a className="inline-flex items-center gap-1.5 text-brand hover:underline" href={`/api/fichas/${f.fichaId}/archivo`}>
                  <Download className="size-[15px]" aria-hidden="true" />
                  {f.archivo.nombreOriginal}
                </a>
              ) : (
                "Sin documento"
              )}
            </dd>
          </div>
        </ListaDetalles>
        {vigente ? (
          <div className="mt-[19px] flex flex-wrap justify-end gap-[9px]">
            <BotonEnlace variante="secundario" href={`/entrevistas?${sel}`}><MessagesSquare aria-hidden="true" />Entrevista</BotonEnlace>
            <BotonEnlace variante="secundario" href={`/atenciones?${sel}`}><HandHeart aria-hidden="true" />Atención</BotonEnlace>
            <BotonEnlace variante="secundario" href={`/seguimientos?${sel}`}><ListChecks aria-hidden="true" />Seguimiento</BotonEnlace>
            <BotonEnlace variante="secundario" href={`/canalizaciones?${sel}`}><Waypoints aria-hidden="true" />Canalización</BotonEnlace>
            <BotonEnlace href={`/fichas?${sel}`}><ContactRound aria-hidden="true" />Abrir ficha</BotonEnlace>
          </div>
        ) : (
          <p className="mt-[19px] text-[13px] text-muted">Periodo anterior: solo consulta. Los registros nuevos se hacen en el periodo actual.</p>
        )}
      </>
    );
  }

  if (pestana === "entrevistas") {
    const pagina = await listarEntrevistas(tutor, [ap], params.cursor);
    return (
      <>
        {pagina.items.length === 0 ? <p className="text-sm text-muted">No hay entrevistas registradas en este periodo.</p> : null}
        <div className="grid gap-3.5">
          {pagina.items.map((e) => (
            <article key={e.id} className="rounded-xl border border-line p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3>Entrevista individual · {formatoFecha(e.fecha)}</h3>
                <span className="flex gap-3 text-sm">
                  <a className="inline-flex items-center gap-1 font-bold text-brand hover:underline" href={`/api/entrevistas/${e.id}/documento?formato=pdf`}><Download className="size-[14px]" aria-hidden="true" />PDF</a>
                  <a className="inline-flex items-center gap-1 font-bold text-brand hover:underline" href={`/api/entrevistas/${e.id}/documento?formato=docx`}><FileText className="size-[14px]" aria-hidden="true" />Word</a>
                </span>
              </div>
              <ListaDetalles className="[&_dd]:font-normal [&_dd]:whitespace-pre-wrap">
                {preguntasDe(e.versionCuestionario).map((p) => (
                  <div key={p.id}><dt>{p.texto}</dt><dd>{e.respuestas[p.id] || "—"}</dd></div>
                ))}
                <div><dt>Observaciones del tutor</dt><dd>{e.observaciones || "—"}</dd></div>
                <div><dt>Diagnóstico inicial</dt><dd className="!mb-0">{e.diagnostico || "—"}</dd></div>
              </ListaDetalles>
            </article>
          ))}
        </div>
        <Paginacion siguiente={pagina.siguienteCursor} href={(cursor) => href({ cursor })} />
      </>
    );
  }

  if (pestana === "atenciones") {
    const pagina = await listarAtenciones(tutor, [ap], params.cursor);
    return (
      <>
        <Tabla
          columnas={[
            { titulo: "Fecha y hora", celda: (a) => formatoFechaHora(a.ocurridaEn) },
            { titulo: "Motivo", celda: (a) => <Etiqueta>{etiquetaMotivo(a.motivo)}</Etiqueta> },
            { titulo: "Notas y acuerdos", celda: (a) => <span className="block max-w-[420px] whitespace-pre-wrap">{a.notasAcuerdos}</span> },
          ]}
          filas={pagina.items}
          clave={(a) => a.id}
          vacio="No hay atenciones registradas en este periodo."
        />
        <Paginacion siguiente={pagina.siguienteCursor} href={(cursor) => href({ cursor })} />
      </>
    );
  }

  if (pestana === "seguimientos") {
    const filtros = { desde: params.desde, hasta: params.hasta, q: params.q, cursor: params.cursor };
    const pagina = await listarSeguimientos(tutor, [ap], filtros);
    const ruta = `/expedientes/${exp.alumnoId}`;
    const base: Record<string, string> = { tab: "seguimientos", periodo: exp.inscripcion.periodoId };
    return <HistorialSeguimientos pagina={pagina} filtros={filtros} ruta={ruta} paramsBase={base} titulo="Sesiones de seguimiento" />;
  }

  if (pestana === "canalizaciones") {
    const pagina = await listarCanalizaciones(tutor, [ap], params.cursor);
    return (
      <>
        <Tabla
          columnas={[
            { titulo: "Fecha", celda: (c) => formatoFecha(c.fecha) },
            { titulo: "Servicio", celda: (c) => c.servicioNombre },
            { titulo: "Estado", celda: (c) => <Etiqueta tono="amber">{etiquetaEstado(c.estado)}</Etiqueta> },
            { titulo: "Motivo", celda: (c) => <span className="block max-w-[260px] whitespace-pre-wrap">{c.motivo}</span> },
            { titulo: "Observaciones", celda: (c) => <span className="block max-w-[220px] whitespace-pre-wrap">{c.observaciones || "—"}</span> },
            { titulo: "Formato", celda: (c) => <DescargasCanalizacion id={c.id} compacto /> },
          ]}
          filas={pagina.items}
          clave={(c) => c.id}
          vacio="No hay canalizaciones registradas en este periodo."
        />
        <Paginacion siguiente={pagina.siguienteCursor} href={(cursor) => href({ cursor })} />
      </>
    );
  }

  // Historial: todos los periodos autorizados del alumno.
  const pagina = await listarHistorial(tutor, exp, {}, params.cursor);
  const periodoDe = new Map(exp.inscripciones.map((i) => [i.alumnoPeriodoId, nombreCortoPeriodo(i.periodo.nombre)]));
  const pestanaDe: Record<string, Pestana> = { entrevista: "entrevistas", atencion: "atenciones", seguimiento: "seguimientos", canalizacion: "canalizaciones" };
  return (
    <>
      <Tabla
        columnas={[
          { titulo: "Actividad", celda: (a) => ETIQUETA_TIPO[a.tipo] },
          { titulo: "Fecha", celda: (a) => formatoFecha(a.fecha) },
          { titulo: "Periodo", celda: (a) => periodoDe.get(a.alumnoPeriodoId) ?? "—" },
          { titulo: "Registró", celda: (a) => (a.tutorId === tutor.id ? "Tú" : "Otro tutor") },
          { titulo: "Detalle", celda: (a) => <Link className="font-bold text-brand hover:underline" href={href({ tab: pestanaDe[a.tipo], cursor: undefined })} scroll={false}>Ver</Link> },
        ]}
        filas={pagina.items}
        clave={(a) => a.tipo + a.id}
        vacio="Aún no hay actividades registradas."
      />
      <Paginacion siguiente={pagina.siguienteCursor} href={(cursor) => href({ cursor })} />
    </>
  );
}
