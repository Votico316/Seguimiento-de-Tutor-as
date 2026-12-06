"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { SelectorAlumno, type OpcionAlumno } from "@/modules/alumnos/SelectorAlumno";
import { Boton } from "@/shared/ui/boton";
import { AreaTexto, Campo, Campos, Entrada, PiePanel } from "@/shared/ui/campos";
import { Aviso } from "@/shared/ui/elementos";
import { TarjetaFormulario } from "@/shared/ui/tarjeta";
import { OPERACION_PENDIENTE, useEnvio } from "@/shared/ui/use-envio";
import { registrarSeguimientoAccion } from "./seguimiento.actions";
import { seguimientoSchema, type SeguimientoEntrada } from "./seguimiento.schema";

export function SeguimientoForm({ opciones, alumnoPeriodoId, hoy }: { opciones: OpcionAlumno[]; alumnoPeriodoId: string; hoy: string }) {
  const router = useRouter();
  const form = useForm<SeguimientoEntrada>({
    resolver: zodResolver(seguimientoSchema) as never,
    defaultValues: { alumnoPeriodoId, operacionId: OPERACION_PENDIENTE, fecha: hoy, avance: "", comentarios: "" },
  });
  const { register, formState, setValue, watch, reset } = form;
  const { enviar, pendiente, error } = useEnvio(form, registrarSeguimientoAccion, {
    alGuardar: () => {
      reset({ ...form.getValues(), avance: "", comentarios: "" });
      router.refresh();
    },
  });
  const e = formState.errors;

  return (
    <TarjetaFormulario>
      <form onSubmit={enviar} noValidate>
        <h2>Registrar avance</h2>
        <Campos>
          <Campo etiqueta="Alumno tutorado" htmlFor="alumnoPeriodoId" error={e.alumnoPeriodoId?.message}>
            <SelectorAlumno
              id="alumnoPeriodoId"
              opciones={opciones}
              value={watch("alumnoPeriodoId")}
              onChange={(v) => setValue("alumnoPeriodoId", v, { shouldValidate: true })}
            />
          </Campo>
          <Campo etiqueta="Fecha de sesión" htmlFor="fecha" error={e.fecha?.message}>
            <Entrada id="fecha" type="date" {...register("fecha")} aria-invalid={!!e.fecha} />
          </Campo>
          <Campo etiqueta="Avance" htmlFor="avance" completo error={e.avance?.message}>
            <AreaTexto id="avance" placeholder="Resuma el avance de la sesión" {...register("avance")} aria-invalid={!!e.avance} />
          </Campo>
          <Campo etiqueta="Comentarios" htmlFor="comentarios" completo error={e.comentarios?.message}>
            <AreaTexto id="comentarios" placeholder="Agregue comentarios de seguimiento" {...register("comentarios")} />
          </Campo>
        </Campos>
        {error ? (
          <Aviso tono="error" className="mt-4">
            {error}
          </Aviso>
        ) : null}
        <PiePanel>
          <Boton type="submit" disabled={pendiente || opciones.length === 0}>
            <Check aria-hidden="true" />
            {pendiente ? "Guardando…" : "Guardar avance"}
          </Boton>
        </PiePanel>
      </form>
    </TarjetaFormulario>
  );
}
