"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Boton } from "@/shared/ui/boton";
import { Campo, Campos, Entrada, PiePanel, Selector } from "@/shared/ui/campos";
import { TarjetaFormulario } from "@/shared/ui/tarjeta";
import { GRUPO_TODOS, TIPOS_REPORTE, type TipoReporte } from "./reporte.schema";

export type OpcionPeriodo = {
  id: string;
  nombre: string;
  inicio: string;
  fin: string;
  grupos: { id: string; etiqueta: string }[];
};

/** Filtros del reporte (P. 9). Formulario GET: la vista previa se arma en el servidor. */
export function FiltrosReporte({
  periodos,
  valores,
  errores,
}: {
  periodos: OpcionPeriodo[];
  valores: { tipo: TipoReporte; periodo: string; grupo: string; desde: string; hasta: string };
  errores: Record<string, string>;
}) {
  const [periodoId, setPeriodoId] = useState(valores.periodo);
  const [grupo, setGrupo] = useState(valores.grupo);
  const [desde, setDesde] = useState(valores.desde);
  const [hasta, setHasta] = useState(valores.hasta);
  const periodo = periodos.find((p) => p.id === periodoId);

  function cambiarPeriodo(id: string) {
    const p = periodos.find((x) => x.id === id);
    setPeriodoId(id);
    setGrupo(p && p.grupos.some((g) => g.id === grupo) ? grupo : GRUPO_TODOS);
    if (p) {
      setDesde(p.inicio);
      setHasta(p.fin);
    }
  }

  return (
    <TarjetaFormulario aria-labelledby="titulo-filtros">
      <form method="get" action="/reportes">
        <h2 id="titulo-filtros">Filtros del reporte</h2>
        <Campos>
          <Campo etiqueta="Tipo de reporte" htmlFor="tipo" error={errores.tipo}>
            <Selector id="tipo" name="tipo" defaultValue={valores.tipo}>
              {Object.entries(TIPOS_REPORTE).map(([id, t]) => (
                <option key={id} value={id}>
                  {t.etiqueta}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Grupo del reporte" htmlFor="grupo" error={errores.grupo}>
            <Selector id="grupo" name="grupo" value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              {periodo?.grupos.map((g) => (
                <option key={g.id} value={g.id}>
                  Grupo {g.etiqueta}
                </option>
              ))}
              <option value={GRUPO_TODOS}>Todos mis grupos</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Periodo académico" htmlFor="periodo" error={errores.periodo}>
            <Selector id="periodo" name="periodo" value={periodoId} onChange={(e) => cambiarPeriodo(e.target.value)}>
              {periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </Selector>
          </Campo>
          <span className="max-[760px]:hidden" aria-hidden="true" />
          <Campo etiqueta="Desde" htmlFor="desde" error={errores.desde}>
            <Entrada id="desde" name="desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          </Campo>
          <Campo etiqueta="Hasta" htmlFor="hasta" error={errores.hasta}>
            <Entrada id="hasta" name="hasta" type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          </Campo>
        </Campos>
        <PiePanel>
          <Boton type="submit">
            <Eye aria-hidden="true" />
            Generar vista previa
          </Boton>
        </PiePanel>
      </form>
    </TarjetaFormulario>
  );
}
