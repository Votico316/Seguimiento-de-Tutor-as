import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { ContextoGrupo } from "@/modules/alumnos/ContextoGrupo";
import { prepararCaptura } from "@/modules/alumnos/captura";
import { nombreCarrera } from "@/modules/alumnos/alumno.types";
import { FichaForm, type OpcionGrupo } from "@/modules/fichas/FichaForm";
import { obtenerFicha } from "@/modules/fichas/ficha.service";
import { BotonDescarga } from "@/shared/ui/boton";
import { Aviso, DosColumnas, Encabezado } from "@/shared/ui/elementos";
import { TarjetaSimple } from "@/shared/ui/tarjeta";

export const metadata: Metadata = { title: "Ficha de identificación" };

export default async function PaginaFichas({ searchParams }: PageProps<"/fichas">) {
  const params = await searchParams;
  const alta = params.nuevo === "1";
  const { tutor, ambito, opciones, seleccion, contexto } = await prepararCaptura(params);
  const ficha = !alta && seleccion ? await obtenerFicha(tutor, seleccion.alumnoPeriodoId) : null;
  const variasCarreras = new Set(ambito.grupos.map((g) => g.carrera)).size > 1;
  const grupos: OpcionGrupo[] = ambito.grupos.map((g) => ({
    id: g.id,
    etiqueta: variasCarreras ? `${g.etiqueta} · ${nombreCarrera(g.carrera)}` : g.etiqueta,
    carrera: nombreCarrera(g.carrera),
    claveCarrera: g.carrera,
    claveGrupo: g.claveGrupo,
    semestre: g.semestre,
  }));
  const periodo = ambito.periodo ? { clave: ambito.periodo.clave, nombre: ambito.periodo.nombre } : null;
  const contextoAlta = {
    ...contexto,
    carrera: ambito.grupo?.carrera,
    semestre: ambito.grupo?.semestre,
    claveGrupo: ambito.grupo?.claveGrupo,
    periodo: ambito.periodo?.nombre,
  };

  return (
    <>
      <Encabezado
        titulo="Ficha de identificación"
        descripcion={
          alta
            ? "Registra a un alumno nuevo con los datos de su ficha."
            : "Captura o actualiza la información y el documento de un alumno."
        }
      />
      <DosColumnas
        principal={
          <>
            {!alta && opciones.length === 0 && grupos.length > 0 ? (
              <Aviso>
                No hay alumnos registrados en este grupo. Usa “Registrar alumno nuevo” para dar de alta al primero con su
                ficha.
              </Aviso>
            ) : null}
            <FichaForm
              key={alta ? "alta" : `${ficha?.alumnoPeriodoId ?? "vacio"}-${ficha?.versionAlumno ?? 0}-${ficha?.versionFicha ?? 0}`}
              modo={alta ? "alta" : "edicion"}
              opciones={opciones}
              ficha={ficha}
              grupos={grupos}
              grupoInicial={ambito.grupo?.id ?? grupos[0]?.id ?? ""}
              periodo={periodo}
            />
          </>
        }
        lateral={
          <>
            <ContextoGrupo {...(alta ? contextoAlta : contexto)} />
            <TarjetaSimple titulo="Formato de identificación">
              <p className="mt-1.5 mb-[13px] text-sm text-muted">
                Plantilla de la ficha para que el alumno la llene en Word. Súbela como Word o exportada a PDF y el sistema
                llenará los campos.
              </p>
              <BotonDescarga href="/formatos/Ficha_de_Identificacion_HU02_AWGST.docx" variante="secundario" download>
                <FileText aria-hidden="true" />
                Descargar formato
              </BotonDescarga>
            </TarjetaSimple>
          </>
        }
      />
    </>
  );
}
