import type { Metadata } from "next";
import { ContextoGrupo } from "@/modules/alumnos/ContextoGrupo";
import { prepararCaptura } from "@/modules/alumnos/captura";
import { HistorialSeguimientos } from "@/modules/seguimientos/HistorialSeguimientos";
import { SeguimientoForm } from "@/modules/seguimientos/SeguimientoForm";
import { listarSeguimientos } from "@/modules/seguimientos/seguimiento.service";
import { DosColumnas, Encabezado } from "@/shared/ui/elementos";
import { hoyInstitucional } from "@/shared/fechas/fechas";

export const metadata: Metadata = { title: "Seguimientos" };

const texto = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function PaginaSeguimientos({ searchParams }: PageProps<"/seguimientos">) {
  const params = await searchParams;
  const { tutor, opciones, seleccion, contexto } = await prepararCaptura(params);
  const filtros = { desde: texto(params.desde), hasta: texto(params.hasta), q: texto(params.q), cursor: texto(params.cursor) };
  const pagina = seleccion
    ? await listarSeguimientos(tutor, [seleccion.alumnoPeriodoId], filtros)
    : { items: [], siguienteCursor: null };

  return (
    <>
      <Encabezado titulo="Seguimientos" descripcion="Consulta el historial y registra el avance de cada sesión." />
      <DosColumnas
        principal={
          <>
            <SeguimientoForm
              key={seleccion?.alumnoPeriodoId ?? "vacio"}
              opciones={opciones}
              alumnoPeriodoId={seleccion?.alumnoPeriodoId ?? ""}
              hoy={hoyInstitucional()}
            />
            {seleccion ? (
              <HistorialSeguimientos
                pagina={pagina}
                filtros={filtros}
                ruta="/seguimientos"
                paramsBase={{ alumno: seleccion.alumnoPeriodoId }}
                titulo={`Historial de sesiones · ${seleccion.nombreCompleto}`}
              />
            ) : null}
          </>
        }
        lateral={<ContextoGrupo {...contexto} />}
      />
    </>
  );
}
