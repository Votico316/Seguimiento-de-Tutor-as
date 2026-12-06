import { readFileSync, writeFileSync } from "node:fs";
import { leerControles, rellenarControles } from "@/shared/documentos/controles-word";
const base = "/home/user/awgst/docs/formatos/";
const r = rellenarControles(readFileSync(base + "AWGST_Reporte_Tutoria_HU08.docx"), {
  periodoAcademico: "Agosto–Diciembre 2026", tutor: "Tutor A (prueba)", grupos: "ISC 7.º A", rangoFechas: "17/08/2026 al 18/12/2026",
  fechaGeneracion: "06/12/2026", totalEntrevistas: "0", totalAtenciones: "2", totalSeguimientos: "1", totalCanalizaciones: "0", totalActividades: "3",
}, { prefijo: "detalle_", filas: Array.from({ length: 6 }, (_, i) => ({ matricula: "0023000" + i, nombreAlumno: "Alumno " + i, grupo: "7.º A", actividad: "Atención", fecha: "10/09/2026" })) });
writeFileSync("/tmp/e2e/gen/reporte.docx", r);
const c = rellenarControles(readFileSync(base + "AWGST_Formato_Canalizacion_HU06.docx"), {
  nombreAlumno: "Alumno Tres Prueba", matricula: "00230003", carrera: "Ingeniería en Sistemas Computacionales", grupo: "7.º B", tutor: "Tutor B (prueba)",
  fecha: "16/09/2026", servicioCodigo: "Becas", estado: "Registrada", motivo: "Apoyo para trámite de beca.\nSegunda línea.", observaciones: "",
});
writeFileSync("/tmp/e2e/gen/canalizacion.docx", c);
console.log(leerControles(c));
