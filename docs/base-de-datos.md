# Base de datos (Supabase)

La base es PostgreSQL en Supabase. Además de guardar los datos, es la que decide qué puede ver y escribir cada tutor.
La app se conecta con la clave pública y la sesión del tutor, así que **todas** sus consultas pasan por estas reglas.

## Tablas

```mermaid
erDiagram
  tutor ||--o{ asignacion_tutor : "tiene"
  grupo_periodo ||--o{ asignacion_tutor : "se asigna"
  periodo_academico ||--o{ grupo_periodo : "agrupa"
  alumno ||--o{ alumno_periodo : "se inscribe"
  grupo_periodo ||--o{ alumno_periodo : "contiene"
  alumno_periodo ||--o| ficha_identificacion : "tiene"
  alumno_periodo ||--o{ archivo_ficha : "documentos"
  ficha_identificacion |o--o| archivo_ficha : "archivo vigente"
  alumno_periodo ||--o{ entrevista : ""
  alumno_periodo ||--o{ atencion : ""
  alumno_periodo ||--o{ seguimiento : ""
  alumno_periodo ||--o{ canalizacion : ""
  servicio_canalizacion ||--o{ canalizacion : "servicio"
```

| Tabla | Qué guarda | Notas |
| --- | --- | --- |
| `tutor` | Perfil del tutor, ligado a su cuenta de Supabase Auth | `habilitado` decide si puede entrar |
| `periodo_academico` | Periodos (`2026-AGO-DIC`) con fecha de inicio y fin | Define el periodo actual |
| `grupo_periodo` | Grupo de un periodo: carrera, semestre y clave (`ISC 7.º A`) | Carrera y semestre del alumno salen de aquí |
| `asignacion_tutor` | Qué grupos tiene cada tutor | `habilitada = false` quita el acceso sin borrar historial |
| `alumno` | Datos personales: matrícula (única), nombre, correo, teléfono, CURP (única), domicilio, fecha de nacimiento | Tiene `version` para edición concurrente |
| `alumno_periodo` | **Inscripción**: un alumno en un grupo de un periodo | Una por alumno y periodo. Todo lo demás cuelga de aquí |
| `ficha_identificacion` | Ficha de la inscripción: promedio anterior y documento vigente | Tiene `version` |
| `archivo_ficha` | Documentos subidos (PDF o DOCX, máximo 10 MiB) y su ruta en Storage | Se conservan todos; la ficha apunta al vigente |
| `entrevista` | Entrevista con versión del cuestionario y respuestas en JSON | Única por `(tutor_id, operacion_id)` |
| `atencion` | Atención con fecha y hora, motivo y notas | Igual |
| `seguimiento` | Avance y comentarios | Igual |
| `canalizacion` | Servicio, motivo, observaciones y estado `registrada` | Igual |
| `servicio_canalizacion` | Catálogo de servicios a los que se canaliza | Lo carga el responsable de la base |

La vista **`actividad_tutoria`** junta las cuatro actividades (tipo, inscripción, tutor y fecha) sin notas sensibles.
Usa `security_invoker`, así que aplica el RLS de quien consulta. La usan el historial, Inicio y Reportes.

Por qué la inscripción es la pieza central: un alumno puede estar en varios periodos, y cada periodo tiene su propio
grupo, ficha y actividades. Así los reportes de un periodo no se mezclan con los de otro.

## Seguridad por fila (RLS)

Regla única: **un tutor habilitado ve y registra solo lo de los alumnos inscritos en grupos donde tiene una asignación
habilitada.**

Las funciones de permiso viven en el esquema `privado`, que no se publica en la API:

| Función | Responde |
| --- | --- |
| `es_tutor_habilitado()` | ¿El usuario con sesión es un tutor habilitado? |
| `puede_ver_grupo(grupo)` | ¿Tiene asignación habilitada en ese grupo? |
| `puede_ver_inscripcion(inscripción)` | ¿La inscripción es de uno de sus grupos? |
| `puede_ver_alumno(alumno)` | ¿El alumno tiene alguna inscripción en sus grupos? |
| `periodo_actual()` | El último periodo cuyo inicio ya pasó, con la fecha de la Ciudad de México (cambio 07) |

Políticas:

- **Lectura** (`SELECT`): cada tabla usa la función que le corresponde. Por ejemplo `atencion_ver` exige
  `puede_ver_inscripcion(alumno_periodo_id)`.
- **Alta** (`INSERT`): solo en `entrevista`, `atencion`, `seguimiento` y `canalizacion`, y solo si la inscripción es
  suya y `tutor_id` es él mismo.
- **Sin edición ni borrado** de registros de tutoría.
- **Sin escritura directa** en `alumno`, `alumno_periodo`, `ficha_identificacion` ni `archivo_ficha`. Eso solo se hace
  con las funciones de abajo.
- El rol `anon` (sin sesión) no tiene ningún permiso.

## Funciones que escriben

Son `SECURITY DEFINER`: corren con permisos de su dueño, pero cada una comprueba primero que el tutor con sesión
tenga acceso. Así nadie puede saltarse las validaciones ni el control de versiones. Sus errores usan los SQLSTATE
`AW400` (validación), `AW404` (no encontrado) y `AW409` (conflicto), que la app traduce.

### `guardar_ficha` (con el cambio 07)

Única vía para actualizar la ficha y los datos del alumno. Pasos:

1. Comprueba que la inscripción sea del tutor.
2. Valida nombre, CURP (formato y que no se repita), fecha de nacimiento y versiones.
3. Si viene `p_matricula`: la normaliza y comprueba que no quede vacía ni se repita.
4. Si viene `p_grupo_periodo_id`: el grupo debe ser del tutor, **del mismo periodo** de la inscripción y solo en el
   periodo actual.
5. Si viene `p_object_key` (un documento nuevo): el archivo tiene que existir en el bucket `fichas`, estar en la
   carpeta de esa inscripción, haberlo subido ese mismo tutor y ser PDF o DOCX de hasta 10 MiB.
6. Actualiza el alumno y la ficha solo si las versiones coinciden. Si no, responde `CONFLICTO`.
7. Devuelve las versiones nuevas.

Se llama desde la app con `supabase.rpc('guardar_ficha', { … })` (`ficha.service.ts`).

### `registrar_alumno_ficha` (cambio 08)

Registra un alumno nuevo desde la ficha, todo en una operación:

1. El grupo debe ser del tutor y del periodo actual.
2. Valida matrícula, nombre, CURP y demás datos.
3. Si la matrícula ya existe, reutiliza a ese alumno solo si el nombre coincide (sin contar acentos, mayúsculas ni espacios de más). Si no,
   responde `CONFLICTO`, para que una matrícula mal escrita no pise a otra persona.
4. Crea la inscripción (si ya estaba inscrito en ese periodo, responde `CONFLICTO`) y la ficha sin documento.
5. Devuelve los ID y versiones, que la app usa para adjuntar el documento con `guardar_ficha`.

## Storage

- Bucket privado **`fichas`**, con límite de 10 MiB y solo PDF y DOCX.
- Ruta de cada archivo: `{alumno_periodo_id}/{uuid}.pdf` (o `.docx`).
- Las políticas de Storage dejan subir y leer solo en carpetas de inscripciones del tutor.
- El navegador sube el archivo con la sesión del tutor justo antes de guardar. Para descargarlo, la app lo lee con la
  sesión del tutor y lo entrega desde `/api/fichas/[fichaId]/archivo`. Nunca hay enlaces públicos.

## Dónde se aplica cada regla

| Regla | Base | App |
| --- | --- | --- |
| Solo alumnos de sus grupos | RLS y funciones | También filtra por sus grupos |
| Registrar solo en el periodo actual | En cambio de grupo (07) y alta de alumno (08) | En todas las capturas (`obtenerInscripcionVigente`) |
| Cambio de grupo dentro del mismo periodo | `guardar_ficha` | Solo ofrece grupos del periodo actual |
| Matrícula y CURP únicas | Restricciones e índices | Muestra el error en el campo |
| Cotejo del documento con el alumno | No | Navegador y servidor (`ficha.cotejo.ts`) |
| Sin duplicados por reintento | Índice único `(tutor_id, operacion_id)` | Reutiliza el `operacion_id` |

## Archivos SQL del repositorio

| Archivo | Para qué |
| --- | --- |
| `supabase/AWGST_base_completa_SUPABASE.sql` | Base completa para un proyecto de Supabase **nuevo**: esquema, RLS y funciones, con 07 y 08 integrados. Sin datos. Después hay que crear el bucket `fichas` con sus políticas. |
| `supabase/AWGST_base_completa_LOCAL.sql` | Lo mismo más la simulación de Auth y Storage, datos de prueba y 19 pruebas. Para PostgreSQL local. |
| `supabase/propuestas/07_…` y `08_…` | Los cambios por separado, para un proyecto que ya tenía la base original. Cada uno trae su archivo de pruebas. |
| `supabase/migrations/` | Esquema, RLS y funciones originales (01 a 03). Los usa el Supabase local. |
| `supabase/seed/` | Usuarios, datos y Storage de prueba para el Supabase local. |
| `src/shared/auth/database.types.ts` | Tipos de TypeScript generados desde la base, para que las consultas se revisen al compilar. |

Si cambia la base, hay que regenerar los tipos con
`npx supabase gen types typescript --local --schema public > src/shared/auth/database.types.ts` (conservando el
encabezado del archivo).
