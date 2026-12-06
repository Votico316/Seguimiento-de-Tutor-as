# Módulos y pantallas

Cada historia de usuario vive en un módulo de `src/modules` y en una ruta de `src/app/(tutor)`. Todas siguen las capas
descritas en [Arquitectura](arquitectura.md): página → acción → servicio → repositorio → Supabase.

| Ruta | Historia | Módulo |
| --- | --- | --- |
| `/iniciar-sesion` | HU-01 Acceso | `acceso` |
| `/inicio` | Panel del tutor | `inicio` |
| `/fichas` | HU-02 Ficha de identificación | `fichas` |
| `/entrevistas` | HU-03 Entrevista individual | `entrevistas` |
| `/atenciones` | HU-04 Atención individual | `atenciones` |
| `/seguimientos` | HU-05 Seguimiento | `seguimientos` |
| `/canalizaciones` | HU-06 Canalización | `canalizaciones` |
| `/expedientes` y `/expedientes/[alumnoId]` | HU-07 Expediente | `expediente` |
| `/reportes` | HU-08 Reportes | `reportes` |

## Acceso (HU-01) · `modules/acceso`

- `FormularioAcceso.tsx`: correo y contraseña, con el mensaje "Credenciales inválidas" si fallan.
- `acceso.actions.ts`: `iniciarSesion` (Supabase Auth y comprobación de tutor habilitado) y `cerrarSesion`.
- `acceso.service.ts`: `obtenerSesion`, `requerirTutor` (para páginas: redirige) y `requerirTutorOperacion` (para
  acciones y descargas: responde `SIN_SESION`).
- Después de entrar, vuelve a la página que se pidió (`?siguiente=`), solo si es una ruta interna.

## Alumnos y ámbito · `modules/alumnos`

No es una pantalla. Es la base que usan todas las capturas.

- `ambito.service.ts`: periodo actual, grupos del tutor y grupo activo (cookie `awgst_grupo`).
- `ambito.actions.ts`: `cambiarAmbito`, que cambia el grupo activo desde el selector superior. Solo acepta grupos del
  periodo actual.
- `alumno.repository.ts`: grupos asignados, periodo actual (`obtenerPeriodoActual`) e inscripciones (`alumno_periodo`).
- `alumno.service.ts`:
  - `opcionesSelector`: los alumnos del grupo activo para el selector.
  - `obtenerAlumnoPeriodo`: una inscripción de los grupos del tutor, para consultar.
  - `obtenerInscripcionVigente`: igual, pero exige que sea del periodo actual. Todas las capturas la llaman antes de
    guardar ("Solo se puede registrar información en el periodo actual").
- `captura.ts` → `prepararCaptura()`: lo que necesita cualquier pantalla de captura (tutor, ámbito, alumnos del grupo,
  alumno elegido y datos del grupo para la tarjeta lateral).
- `SelectorAlumno.tsx` y `ContextoGrupo.tsx`: el selector de alumno y la tarjeta "Grupo de tutoría".

## Inicio · `modules/inicio`

- `inicio.service.ts` → `obtenerPanel()`: cuenta alumnos, fichas y seguimientos del grupo activo, trae las últimas 5
  actividades y marca los días del mes que tienen actividad.
- `AgendaGrupo.tsx`: calendario mensual (lunes primero). Se navega con `?mes=AAAA-MM` y se elige un día con `?dia=`,
  que muestra la lista de actividades de ese día.
- La página muestra el saludo, las tres cifras, las acciones rápidas, la actividad reciente y la agenda.

## Ficha de identificación (HU-02) · `modules/fichas`

Es el módulo más grande, porque registra alumnos nuevos, actualiza sus datos y lee documentos.

### Archivos

| Archivo | Qué hace |
| --- | --- |
| `FichaForm.tsx` | El formulario, en modo "edición" o "alta" (`/fichas?nuevo=1`). |
| `ficha.schema.ts` | Esquemas Zod: `fichaSchema` (edición) y `altaSchema` (alumno nuevo, matrícula obligatoria). |
| `ficha.actions.ts` | `guardarFichaAccion` y `registrarAlumnoAccion`. |
| `ficha.service.ts` | `obtenerFicha`, `prepararImportacion`, `guardarFicha` y `registrarAlumno`. |
| `ficha.repository.ts` | Lectura de la ficha y su archivo. |
| `extractor-ficha.ts` | Lee los datos de un PDF o DOCX subido (ver [Documentos](documentos-word-pdf.md)). |
| `ficha.cotejo.ts` | Compara lo leído con el alumno y grupo de destino. Se usa en el navegador y en el servidor. |
| `app/api/fichas/importacion/route.ts` | Recibe el archivo y devuelve el borrador con los datos leídos. |
| `app/api/fichas/[fichaId]/archivo/route.ts` | Descarga el documento guardado (desde el bucket privado). |

### Comportamiento en pantalla

- **Bloqueo.** En edición, todos los campos son de solo lectura y no se puede cargar documento hasta que se elige un
  alumno y se activa "Habilitar modificación de datos". Al desactivarla se descartan los cambios. Después de guardar
  vuelve a bloquearse.
- **Alta.** "Registrar alumno nuevo" abre el formulario editable. Pide la matrícula y el grupo (de los del tutor en el
  periodo actual). Carrera, semestre y periodo salen del grupo.
- **Importación.** Al soltar un PDF o DOCX, el navegador lo manda a `/api/fichas/importacion`. El servidor lo lee y
  devuelve los valores. Los campos llenados dicen "Tomado del documento." y los dudosos salen en ámbar. En el alta
  también se sugieren la matrícula y el grupo del documento.
- **PDF escaneado.** Si el PDF casi no tiene texto, se avisa que los datos se capturan a mano, pero el archivo se
  adjunta igual.
- **Cotejo.** Si el documento trae otra matrícula u otro periodo, se bloquea el guardado: puede ser la ficha de otro
  alumno. Las diferencias de carrera, grupo o semestre solo se marcan para revisión.
- **Fecha de nacimiento.** Si hay CURP y la fecha está vacía, aparece "Usar la fecha de la CURP".

### Guardar una ficha (edición)

```mermaid
sequenceDiagram
  participant F as FichaForm
  participant ST as Storage (bucket fichas)
  participant A as guardarFichaAccion
  participant DB as guardar_ficha (SQL)
  F->>ST: sube el archivo a {alumno_periodo_id}/{uuid}.pdf con la sesión del tutor
  F->>A: datos + versiones + ruta del archivo
  A->>A: exige periodo actual; si hay archivo, lo vuelve a leer y coteja
  A->>DB: rpc('guardar_ficha', …)
  DB->>DB: permiso, validaciones, archivo, versiones, cambio de grupo
  DB-->>A: nuevas versiones
  A-->>F: "Ficha guardada." y la pantalla se recarga
```

- La matrícula y el grupo solo se mandan si cambiaron. El grupo nuevo tiene que ser del tutor y del periodo actual.
- El servidor no confía en el cotejo del navegador: vuelve a descargar el archivo de Storage y lo compara antes de
  llamar a la base.
- Si la base dice que la versión cambió, aparece "Cargar la versión actual".

### Registrar un alumno nuevo (alta)

1. `registrarAlumnoAccion` llama a `rpc('registrar_alumno_ficha', …)`. La base crea al alumno, su inscripción en el
   grupo y su ficha sin archivo, todo junto.
2. Si la matrícula ya existía (un alumno que se reinscribe), se reutiliza ese alumno solo si el nombre coincide. Si no
   coincide, responde con un conflicto en el campo matrícula.
3. Si se subió documento, el navegador lo sube a la carpeta de la nueva inscripción y se llama a `guardar_ficha` para
   adjuntarlo.
4. La pantalla cambia a la ficha del alumno recién registrado.

## Entrevista individual (HU-03) · `modules/entrevistas`

- `cuestionario.ts`: preguntas del formato oficial, con versión (`AWGST-HU03-v1`). Los ID de pregunta son las
  etiquetas de los controles del Word, así la captura y el documento coinciden. Si cambian las preguntas se agrega una
  versión nueva y las entrevistas viejas se siguen leyendo con la suya.
- Se guarda en `entrevista` con `respuestas` en JSON (`{"respuesta_01": "…"}`), observaciones y diagnóstico.
- `generarDocumentoEntrevista` + `app/api/entrevistas/[id]/documento?formato=docx|pdf`: llena
  `AWGST_Entrevista_Individual_HU03.docx` y lo descarga en Word o PDF.

## Atención individual (HU-04) · `modules/atenciones`

- Fecha, hora, motivo (académico, psicológico, familiar o económico) y notas y acuerdos.
- La fecha y la hora se combinan en `ocurrida_en` con la zona horaria de la institución. El formulario propone la
  fecha y hora actuales.
- Las atenciones registradas se consultan en el expediente del alumno.

## Seguimiento (HU-05) · `modules/seguimientos`

- Fecha, avance y comentarios.
- `HistorialSeguimientos.tsx`: historial del alumno con filtros por rango de fechas y texto, y paginación.

## Canalización (HU-06) · `modules/canalizaciones`

- Servicio (del catálogo `servicio_canalizacion`), fecha, motivo y observaciones. El estado es "Registrada".
- `generarDocumento` + `app/api/canalizaciones/[id]/documento`: llena `AWGST_Formato_Canalizacion_HU06.docx` en Word
  o PDF.

## Expediente (HU-07) · `modules/expediente`

- `VistaExpedientes.tsx`: lista de alumnos con búsqueda por nombre o matrícula, y el detalle del alumno elegido.
- `PestanasExpediente.tsx`: Ficha, Entrevistas, Atenciones, Seguimientos, Canalizaciones e Historial (`?tab=`).
- `ContenidoExpediente.tsx`: el contenido de cada pestaña, con "Registros anteriores" para paginar.
- `consulta-actividades.ts`: lee la vista `actividad_tutoria` (las cuatro actividades juntas) para el historial,
  Inicio y Reportes.
- Si el alumno tiene inscripciones en varios periodos, se elige el periodo con unas pestañas pequeñas. En periodos
  anteriores no aparecen los botones de captura: "Periodo anterior: solo consulta".
- Un alumno que no existe o no es del tutor responde 404.

## Reportes (HU-08) · `modules/reportes`

- `FiltrosReporte.tsx`: tipo (resumen, entrevistas o seguimientos), periodo, grupo (uno o todos) y rango de fechas.
  Por defecto: periodo actual, grupo activo y todo el periodo.
- `reporte.service.ts`:
  - `resolverFiltros`: valida los filtros contra los periodos y grupos del tutor.
  - `previsualizar`: totales por tipo de actividad y detalle ordenado por fecha y alumno.
  - `exportar`: llena `AWGST_Reporte_Tutoria_HU08.docx` con una fila por actividad.
- `VistaPreviaReporte.tsx`: tabla de totales y detalle paginado de 25 en 25.
- `app/api/reportes/documento?…&formato=docx|pdf`: descarga con los mismos filtros. Un grupo de otro tutor responde 400.
