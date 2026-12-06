# AWGST · Sistema de Tutorías

Sistema de control de tutorías del Instituto Tecnológico Superior Zacatecas Norte (TecNM).
Implementa las historias HU-01 a HU-08 del diseño técnico v0.2 (`docs/diseno-tecnico.md`).

**Stack:** Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 + Supabase (Auth, Postgres con RLS y Storage privado).
Los formatos oficiales en Word se llenan en el servidor y se convierten a PDF con LibreOffice sin interfaz.

| Historia | Pantalla | Qué hace |
|---|---|---|
| HU-01 Acceso | `/iniciar-sesion` | Correo y contraseña. Solo tutores habilitados. "Credenciales inválidas" si fallan. |
| HU-02 Ficha | `/fichas` | Registra al alumno nuevo o actualiza su ficha. Captura manual o importación de PDF/Word (`docs/formatos/Ficha_de_Identificacion_HU02_AWGST.docx`). Bloqueada hasta elegir alumno y activar "Habilitar modificación de datos". |
| HU-03 Entrevista | `/entrevistas` | Cuestionario oficial, observaciones y diagnóstico. Descarga en PDF/Word. |
| HU-04 Atención | `/atenciones` | Fecha, hora, motivo y acuerdos. |
| HU-05 Seguimiento | `/seguimientos` | Avance y comentarios, historial con filtros por fecha y texto. |
| HU-06 Canalización | `/canalizaciones` | Servicio del catálogo, motivo, observaciones. Formato oficial en PDF/Word. |
| HU-07 Expediente | `/expedientes` | Ficha, entrevistas, atenciones, seguimientos, canalizaciones e historial de todos los periodos. |
| HU-08 Reportes | `/reportes` | Resumen de actividades, entrevistas o seguimientos por grupo, periodo y fechas. Vista previa y descarga con el formato oficial. |

## Reglas acordadas con el equipo

- **Seguridad:** la aplicación usa solo la clave pública (*publishable*) y la sesión del tutor, así que el RLS siempre aplica. La clave secreta (service_role) **nunca** va en la app ni en GitHub.
- **Ficha:** se escribe únicamente con `supabase.rpc('guardar_ficha', …)`. El documento se sube primero al bucket privado `fichas` en `{alumno_periodo_id}/{uuid}.pdf|docx` y esa ruta va en `p_object_key`.
- **Alumnos nuevos:** los registra el tutor desde la ficha (`registrar_alumno_ficha`, propuesta 08). Si la matrícula ya existe (reinscripción), se reutiliza el alumno solo si el nombre coincide.
- **Ficha bloqueada por defecto:** los campos y la carga del documento quedan bloqueados hasta que se elige un alumno y se activa la casilla "Habilitar modificación de datos", o se entra a "Registrar alumno nuevo". Al desactivar la casilla se descartan los cambios sin guardar.
- **Datos académicos:** con esa misma casilla se corrige la matrícula o se cambia al alumno a otro grupo **del mismo tutor y del mismo periodo** (propuesta 07). Carrera y semestre vienen del grupo.
- **Periodo actual:** se calcula con la fecha de hoy en `America/Mexico_City`: es el último periodo que ya inició. Solo se registra información en ese periodo. Los periodos anteriores quedan de consulta en expedientes y reportes.
- **Capturas** (entrevista, atención, seguimiento, canalización): `INSERT` directo con `operacion_id` generado en el navegador. Un doble clic o reintento no duplica registros.
- **Importación:** acepta DOCX de la plantilla (lee los controles de contenido) y PDF con texto exportado de Word. Un PDF escaneado se detecta y se pide captura manual (sin OCR). Una matrícula o un periodo distintos a los del alumno bloquean el guardado.

## Variables de entorno

Copia `.env.example` como `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
# SOFFICE_PATH=/usr/bin/soffice   # opcional. En Windows, si no se pone, usa C:\Program Files\LibreOffice\program\soffice.exe
```

`.env.local` no se sube a GitHub.

## Desarrollo local

Requisitos: Node 22, Docker, LibreOffice (para los PDF).

```bash
npm install
npx supabase start          # Supabase local (Auth, Postgres, Storage)
npx supabase db reset       # migraciones 01-03 + semillas + propuestas 07 y 08
npm run dev                 # http://localhost:3000
```

Usa la URL `http://127.0.0.1:54321` y la clave *publishable* que muestra `npx supabase status` en `.env.local`.

Cuentas de prueba (solo local), contraseña `Prueba123!`:

| Correo | Grupo |
|---|---|
| `tutor.a@awgst.test` | ISC 7.º A |
| `tutor.b@awgst.test` | ISC 7.º B |
| `tutor.c.deshabilitado@awgst.test` | deshabilitado, no puede entrar |

Otros comandos: `npm run lint`, `npm run typecheck` (genera los tipos de rutas y corre `tsc`), `npm run build`.
Tipos de la base: `npx supabase gen types typescript --local --schema public > src/shared/auth/database.types.ts` (conserva el encabezado del archivo).

## Base de datos (`supabase/`)

| Archivo | Uso |
|---|---|
| `migrations/…01_esquema.sql`, `…02_rls.sql`, `…03_funciones.sql` | Base modificada entregada por el responsable de base de datos, sin cambios. |
| `propuestas/07_guardar_ficha_cambio_grupo_PROPUESTA.sql` | `guardar_ficha` con `p_matricula` y `p_grupo_periodo_id`, y `privado.periodo_actual()`. |
| `propuestas/08_registrar_alumno_ficha_PROPUESTA.sql` | `registrar_alumno_ficha`: alta de alumno + inscripción + ficha desde la ficha. |
| `propuestas/0X_pruebas_PROPUESTA.sql` | Pruebas de 07 y 08 (cada bloque termina en `ROLLBACK`). |
| `AWGST_base_completa_LOCAL.sql` | Todo en un archivo para PostgreSQL local (00 a 05 con 07 y 08 integrados y sus 19 pruebas). |
| `AWGST_base_completa_SUPABASE.sql` | Estructura, RLS y funciones para un proyecto Supabase nuevo (sin datos ni pruebas). |
| `seed/00_usuarios_locales.sql`, `seed/04_datos_prueba.sql` | Usuarios y datos ficticios del Supabase local. |
| `seed/06_storage_provisional_LOCAL.sql` | Bucket `fichas` y políticas **provisionales** para el entorno local. En la nube se usa el 06 oficial. |

Para el proyecto de Supabase que ya tiene 01 a 06: ejecutar 07 y después 08 en el SQL Editor.

## Script del administrador (cuentas de tutor)

La app no crea cuentas. El administrador usa `scripts/admin/awgst-admin.mjs` en su equipo, con la clave secreta en
`scripts/admin/.env.admin` (copiar de `.env.admin.example`; ese archivo no se sube a GitHub).

```bash
A="node --env-file=scripts/admin/.env.admin scripts/admin/awgst-admin.mjs"

$A crear-tutor   --correo tutor@itszn.edu.mx --nombre "Nombre Apellido"        # imprime una contraseña temporal
$A asignar-grupo --correo tutor@itszn.edu.mx --periodo 2026-AGO-DIC --carrera ISC --semestre 7 --grupo A
# Si el periodo no existe, agrega: --nombre-periodo "Agosto–Diciembre 2026" --inicio 2026-08-17 --fin 2026-12-18
$A quitar-grupo  --correo tutor@itszn.edu.mx --periodo 2026-AGO-DIC --carrera ISC --semestre 7 --grupo A
$A deshabilitar-tutor --correo tutor@itszn.edu.mx
$A habilitar-tutor    --correo tutor@itszn.edu.mx
$A listar
```

El grupo se crea si no existe. Quitar un grupo deshabilita la asignación (no borra historial). Los alumnos no se
cargan aquí: el tutor los registra con la ficha.

Si aparece `permission denied`, el proyecto no expone tablas nuevas automáticamente. Ejecuta una vez en el SQL Editor:
`GRANT SELECT, INSERT, UPDATE ON tutor, periodo_academico, grupo_periodo, asignacion_tutor TO service_role;`

## Despliegue en Render

El repositorio incluye `Dockerfile` (Next.js *standalone* + LibreOffice + fuentes Liberation, compatibles con Times New
Roman y Arial) y `render.yaml`.

1. En Render: **New → Blueprint** (o Web Service con runtime Docker) apuntando a este repositorio.
2. Variables: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Render las pasa también al build,
   donde se incrustan en el código del navegador (por eso solo va la clave pública).
3. Health check: `/api/salud`.

## Documentación

La documentación completa está en [`docs/`](docs/README.md): arquitectura, módulos, base de datos, documentos
Word/PDF y operación.

## Estructura del código

```
src/
  app/                    rutas (páginas, acciones y Route Handlers)
    (tutor)/…             pantallas con sesión
    api/…                 descargas, importación de ficha y salud
  modules/                un módulo por función: acceso, alumnos, fichas, entrevistas,
                          atenciones, seguimientos, canalizaciones, expediente, reportes, inicio
  shared/                 sesión Supabase, errores, fechas, UI, motor de documentos Word/PDF
docs/formatos/            plantillas oficiales (controles de contenido de Word)
```

## Pendientes conocidos

- OCR para fichas escaneadas (hoy se detectan y se piden a mano).
- Retiro automático de documentos subidos que no quedaron asociados a una ficha (requiere política DELETE en Storage).
- Formato `.doc` de Word antiguo: no compatible; se pide guardar como `.docx` o PDF.
