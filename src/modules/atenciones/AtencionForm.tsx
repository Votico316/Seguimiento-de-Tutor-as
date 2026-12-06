"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { SelectorAlumno, type OpcionAlumno } from "@/modules/alumnos/SelectorAlumno";
import { Boton, BotonEnlace } from "@/shared/ui/boton";
import { AreaTexto, Campo, Campos, Entrada, PiePanel, Selector } from "@/shared/ui/campos";
import { Aviso } from "@/shared/ui/elementos";
import { TarjetaFormulario } from "@/shared/ui/tarjeta";
import { useEnvio } from "@/shared/ui/use-envio";
import { registrarAtencionAccion } from "./atencion.actions";
import { atencionSchema, MOTIVOS_ATENCION, type AtencionEntrada } from "./atencion.schema";

export function AtencionForm({
  opciones,
  alumnoPeriodoId,
  hoy,
  ahora,
}: {
  opciones: OpcionAlumno[];
  alumnoPeriodoId: string;
  hoy: string;
  ahora: string;
}) {
  const form = useForm<AtencionEntrada>({
    resolver: zodResolver(atencionSchema.omit({ operacionId: true })) as never,
    defaultValues: { alumnoPeriodoId, fecha: hoy, hora: ahora, motivo: "academico", notasAcuerdos: "", operacionId: "" },
  });
  const { register, formState, setValue, watch, reset } = form;
  const { enviar, pendiente, error } = useEnvio(form, registrarAtencionAccion, {
    alGuardar: () => reset({ ...form.getValues(), notasAcuerdos: "" }),
  });
  const e = formState.errors;
  const alumno = opciones.find((o) => o.alumnoPeriodoId === watch("alumnoPeriodoId"));

  return (
    <TarjetaFormulario>
      <form onSubmit={enviar} noValidate>
        <h2>Nueva atención</h2>
        <Campos>
          <Campo etiqueta="Alumno tutorado" htmlFor="alumnoPeriodoId" completo error={e.alumnoPeriodoId?.message}>
            <SelectorAlumno
              id="alumnoPeriodoId"
              opciones={opciones}
              value={watch("alumnoPeriodoId")}
              onChange={(v) => setValue("alumnoPeriodoId", v, { shouldValidate: true })}
            />
          </Campo>
          <Campo etiqueta="Fecha" htmlFor="fecha" error={e.fecha?.message}>
            <Entrada id="fecha" type="date" {...register("fecha")} aria-invalid={!!e.fecha} />
          </Campo>
          <Campo etiqueta="Hora" htmlFor="hora" error={e.hora?.message}>
            <Entrada id="hora" type="time" {...register("hora")} aria-invalid={!!e.hora} />
          </Campo>
          <Campo etiqueta="Motivo" htmlFor="motivo" completo error={e.motivo?.message}>
            <Selector id="motivo" {...register("motivo")}>
              {MOTIVOS_ATENCION.map((m) => (
                <option key={m.valor} value={m.valor}>
                  {m.etiqueta}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Notas y acuerdos" htmlFor="notasAcuerdos" completo error={e.notasAcuerdos?.message}>
            <AreaTexto
              id="notasAcuerdos"
              placeholder="Escriba las notas y los acuerdos de la sesión"
              {...register("notasAcuerdos")}
              aria-invalid={!!e.notasAcuerdos}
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
            <Link href={`/expedientes/${alumno.alumnoId}?tab=atenciones`} className="mr-auto self-center text-sm font-bold text-brand hover:underline">
              Ver atenciones en el expediente
            </Link>
          ) : null}
          <BotonEnlace href="/inicio" variante="secundario">
            Volver
          </BotonEnlace>
          <Boton type="submit" disabled={pendiente || opciones.length === 0}>
            <Check aria-hidden="true" />
            {pendiente ? "Guardando…" : "Registrar atención"}
          </Boton>
        </PiePanel>
      </form>
    </TarjetaFormulario>
  );
}
