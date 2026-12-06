"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { DatosIdentificacion } from "@/modules/alumnos/DatosIdentificacion";
import { SelectorAlumno, type OpcionAlumno } from "@/modules/alumnos/SelectorAlumno";
import { Boton } from "@/shared/ui/boton";
import { AreaTexto, Campo, Campos, Entrada, PiePanel, Selector } from "@/shared/ui/campos";
import { Aviso } from "@/shared/ui/elementos";
import { Separador, TarjetaFormulario } from "@/shared/ui/tarjeta";
import { OPERACION_PENDIENTE, useEnvio } from "@/shared/ui/use-envio";
import { registrarCanalizacionAccion } from "./canalizacion.actions";
import { canalizacionSchema, type CanalizacionEntrada, type ServicioCanalizacion } from "./canalizacion.schema";

export function CanalizacionForm({
  opciones,
  alumnoPeriodoId,
  hoy,
  tutor,
  servicios,
}: {
  opciones: OpcionAlumno[];
  alumnoPeriodoId: string;
  hoy: string;
  tutor: string;
  servicios: ServicioCanalizacion[];
}) {
  const router = useRouter();
  const form = useForm<CanalizacionEntrada>({
    resolver: zodResolver(canalizacionSchema) as never,
    defaultValues: { alumnoPeriodoId, operacionId: OPERACION_PENDIENTE, servicioCodigo: "", fecha: hoy, motivo: "", observaciones: "" },
  });
  const { register, formState, setValue, watch, reset } = form;
  const seleccion = watch("alumnoPeriodoId");
  const alumno = opciones.find((o) => o.alumnoPeriodoId === seleccion);
  const { enviar, pendiente, error } = useEnvio(form, registrarCanalizacionAccion, {
    alGuardar: (r) => {
      reset({ ...form.getValues(), servicioCodigo: "", motivo: "", observaciones: "" });
      const p = new URLSearchParams({ alumno: seleccion, guardada: r.id });
      router.replace(`/canalizaciones?${p}`, { scroll: false });
      router.refresh();
    },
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
          <Campo etiqueta="Fecha de canalización" htmlFor="fecha" error={e.fecha?.message}>
            <Entrada id="fecha" type="date" {...register("fecha")} aria-invalid={!!e.fecha} />
          </Campo>
        </Campos>
        <DatosIdentificacion alumno={alumno} tutor={tutor} />

        <Separador />
        <h2>Datos de la canalización</h2>
        <Campos>
          <Campo etiqueta="Servicio solicitado" htmlFor="servicioCodigo" error={e.servicioCodigo?.message}>
            <Selector id="servicioCodigo" {...register("servicioCodigo")} aria-invalid={!!e.servicioCodigo}>
              <option value="">Selecciona un servicio</option>
              {servicios.map((s) => (
                <option key={s.codigo} value={s.codigo}>
                  {s.nombre}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Estado" htmlFor="estado" ayuda="El estado inicial lo asigna el sistema.">
            <Selector id="estado" disabled defaultValue="registrada">
              <option value="registrada">Registrada</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Motivo de la canalización" htmlFor="motivo" completo error={e.motivo?.message}>
            <AreaTexto
              id="motivo"
              placeholder="Describe brevemente por qué se solicita el servicio."
              {...register("motivo")}
              aria-invalid={!!e.motivo}
            />
          </Campo>
          <Campo etiqueta="Observaciones adicionales" htmlFor="observaciones" completo error={e.observaciones?.message}>
            <AreaTexto
              id="observaciones"
              placeholder="Incluye la información necesaria para que el área receptora atienda la solicitud."
              {...register("observaciones")}
            />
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
            {pendiente ? "Guardando…" : "Guardar canalización"}
          </Boton>
        </PiePanel>
      </form>
    </TarjetaFormulario>
  );
}
