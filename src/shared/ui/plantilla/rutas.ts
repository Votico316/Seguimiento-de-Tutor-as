import {
  ChartNoAxesColumnIncreasing,
  ContactRound,
  FolderOpen,
  HandHeart,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

export type Ruta = { href: string; titulo: string; icono: LucideIcon };

export const RUTAS: Record<string, Ruta> = {
  inicio: { href: "/inicio", titulo: "Inicio", icono: LayoutDashboard },
  fichas: { href: "/fichas", titulo: "Ficha de identificación", icono: ContactRound },
  entrevistas: { href: "/entrevistas", titulo: "Entrevistas", icono: MessagesSquare },
  atenciones: { href: "/atenciones", titulo: "Atenciones", icono: HandHeart },
  seguimientos: { href: "/seguimientos", titulo: "Seguimientos", icono: ListChecks },
  canalizaciones: { href: "/canalizaciones", titulo: "Canalizaciones", icono: Waypoints },
  expedientes: { href: "/expedientes", titulo: "Expedientes", icono: FolderOpen },
  reportes: { href: "/reportes", titulo: "Reportes", icono: ChartNoAxesColumnIncreasing },
};

export const SECCIONES: { titulo?: string; rutas: string[] }[] = [
  { rutas: ["inicio"] },
  { titulo: "Registro", rutas: ["fichas", "entrevistas", "atenciones", "seguimientos", "canalizaciones"] },
  { titulo: "Consulta", rutas: ["expedientes", "reportes"] },
];

export function rutaActual(pathname: string): Ruta {
  const clave = pathname.split("/")[1] ?? "inicio";
  return RUTAS[clave] ?? RUTAS.inicio;
}
