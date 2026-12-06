"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { DatosIdentificacion } from "@/modules/alumnos/DatosIdentificacion";
import { SelectorAlumno, type OpcionAlumno } from "@/modules/alumnos/SelectorAlumno";
import { Boton, BotonEnlace } from "@/shared/ui/boton";
import { AreaTexto, Campo, Campos, Entrada, PiePanel } from "@/shared/ui/campos";
import { Aviso } from "@/shared/ui/elementos";
import { Separador, TarjetaFormulario } from "@/shared/ui/tarjeta";
import { OPERACION_PENDIENTE, useEnvio } from "@/shared/ui/use-envio";
import { PREGUNTAS_ACTIVAS } from "./cuestionario";
import { registrarEntrevistaAccion } from "./entrevista.actions";
import { entrevistaSchema, type EntrevistaEntrada } from "./entrevista.schema";

const respuestasVacias = Object.fromEntries(PREGUNTAS_ACTIVAS.map((p) => [p.id, ""]));

export function EntrevistaForm({
  opciones,
  alumnoPeriodoId,
  hoy,
  tutor,
}: {
  opciones: OpcionAlumno[];
  alumnoPeriodoId: string;
  hoy: string;
  tutor: string;
}) {
  const form = useForm<EntrevistaEntrada>({
    resolver: zodResolver(entrevistaSchema) as never,
    defaultValues: { alumnoPeriodoId, operacionId: OPERACION_PENDIENTE, fecha: hoy, respuestas: respuestasVacias, observaciones: "", diagnostico: "" },
  });
  const { register, formState, setValue, watch, reset } = form;
  const seleccion = watch("alumnoPeriodoId");
  const alumno = opciones.find((o) => o.alumnoPeriodoId === seleccion);
  const { enviar, pendiente, error } = useEnvio(form, registrarEntrevistaAccion, {
    alGuardar: () => reset({ ...form.getValues(), respuestas: respuestasVacias, observaciones: "", diagnostico: "" }),
  });
  const e = formState.errors;

  return (
    <TarjetaFormulario>
      <form onSubmit={enviar} noValidate>
        <h2>Datos de identificación</h2>
        <Campos>
          <Campo etiqueta="Nombre completo del alumno" htmlFor="alumnoPeriodoId" error={e.alumnoPeriodoId?.message}>
            <SelectorAlumno
              id="alumnoPeriodoId"
              opciones={opciones}
              value={seleccion}
              onChange={(v) => setValue("alumnoPeriodoId", v, { shouldValidate: true })}
            />
          </Campo>
          <Campo etiqueta="Fecha de la entrevista" htmlFor="fecha" error={e.fecha?.message}>
            <Entrada id="fecha" type="date" {...register("fecha")} aria-invalid={!!e.fecha} />
          </Campo>
        </Campos>
        <DatosIdentificacion alumno={alumno} tutor={tutor} />

        <Separador />
        <h2>Preguntas y respuestas</h2>
        <Campos>
          {PREGUNTAS_ACTIVAS.map((p) => (
            <Campo key={p.id} etiqueta={p.texto} htmlFor={p.id} completo error={e.respuestas?.[p.id]?.message}>
              <AreaTexto id={p.id} placeholder={p.ayuda} {...register(`respuestas.${p.id}` as const)} />
            </Campo>
          ))}
        </Campos>

        <Separador />
        <h2>Observaciones y diagnóstico</h2>
        <Campos>
          <Campo etiqueta="Observaciones del tutor" htmlFor="observaciones" completo error={e.observaciones?.message}>
            <AreaTexto id="observaciones" placeholder="Registra los puntos relevantes de la entrevista." {...register("observaciones")} />
          </Campo>
          <Campo etiqueta="Diagnóstico inicial" htmlFor="diagnostico" completo error={e.diagnostico?.message}>
            <AreaTexto
              id="diagnostico"
              placeholder="Resume la situación identificada y las necesidades de apoyo."
              {...register("diagnostico")}
            />
          </Campo>
        </Campos>

        {error ? (
          <Aviso tono="error" className="mt-4">
            {error}
          </Aviso>
        ) : null}
        <PiePanel>
          {alumno ? (
            <Link href={`/expedientes/${alumno.alumnoId}?tab=entrevistas`} className="mr-auto self-center text-sm font-bold text-brand hover:underline">
              Ver entrevistas en el expediente
            </Link>
          ) : null}
          <BotonEnlace href="/inicio" variante="secundario">
            Volver
          </BotonEnlace>
          <Boton type="submit" disabled={pendiente || opciones.length === 0}>
            <Check aria-hidden="true" />
            {pendiente ? "Guardando…" : "Guardar entrevista"}
          </Boton>
        </PiePanel>
      </form>
    </TarjetaFormulario>
  );
}
