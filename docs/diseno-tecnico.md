# Diseño técnico del Sistema de Tutorías AWGST

**Versión 0.2 · Propuesta para implementación · CapsuleCorp 7.º A**

AWGST registra el trabajo de tutoría de un alumno desde su ficha inicial hasta el reporte institucional. La propuesta concentra la aplicación en un proyecto Next.js y organiza el código por función. Todos los módulos usan la misma identidad del tutor, la misma referencia al alumno dentro de un periodo y las mismas reglas de acceso. Cada integrante puede desarrollar sus dos historias con datos de prueba mientras se integran las demás.

**Decisión de despliegue.** Usar servicios web gestionados. Supabase Cloud aloja PostgreSQL, Auth y Storage. Vercel y Render son las opciones propuestas para Next.js. Un integrante prepara la base de datos y otro implementa la aplicación.

## 1. Alcance y correspondencia con los diseños

Se toman como criterios funcionales las ocho historias del *Story Writing Workshop*. Los wireframes orientan las pantallas y el documento tecnológico aporta el stack. La propuesta de citas, solicitudes, agenda operativa y perfiles de alumno, receptor o administrador del documento tecnológico queda como ampliación por definir. Dentro de este alcance, el tutor es el perfil operativo y las cuentas y asignaciones se preparan mediante un procedimiento de configuración. El calendario y la lista de pendientes que aparecen en la maqueta se pueden incorporar cuando exista una historia con reglas y fuente de datos.

| Historia | Módulo y pantalla | Resultado que debe comprobarse |
|---|---|---|
| HU-01 · Acceso | Acceso, `/iniciar-sesion` y `/inicio`. Wireframes pp. 1–2. | Correo y contraseña válidos de un tutor habilitado abren su panel. Las credenciales incorrectas muestran «Credenciales inválidas». Las vistas y operaciones privadas requieren una cuenta autorizada. |
| HU-02 · Ficha | Alumnos y Ficha, `/fichas`. P. 3. | Capturar datos manualmente o extraerlos automáticamente de un PDF o DOCX. Ambos caminos actualizan la misma ficha con las mismas validaciones y conservan el registro anterior si falla el guardado. |
| HU-03 · Entrevista | Entrevistas, `/entrevistas`. P. 4. | Seleccionar alumno, guardar respuestas, observaciones y datos del diagnóstico, confirmar y recuperar la entrevista en su expediente después de recargar o volver a iniciar sesión. |
| HU-04 · Atención | Atenciones, `/atenciones`. P. 5. | Registrar fecha, hora, motivo, notas o acuerdos. Cada registro se asocia al alumno seleccionado y pueden existir varias atenciones por alumno. |
| HU-05 · Seguimiento | Seguimientos, `/seguimientos`. P. 6. | Guardar fecha, avance y comentarios. Consultar un historial cronológico con filtros dentro del ámbito autorizado. |
| HU-06 · Canalización | Canalizaciones, `/canalizaciones`. P. 7. | Guardar tipo de servicio, motivo, observaciones, fecha y estado. Consultar el registro en el expediente y descargar un formato oficial en DOCX o PDF con alumno, tutor, fecha, servicio y motivo. |
| HU-07 · Expediente | Expediente, `/expedientes` y `/expedientes/[alumnoId]`. P. 8. | Buscar dentro de los alumnos asignados por nombre o matrícula y consultar ficha, entrevistas, atenciones, seguimientos, canalizaciones e historial en una vista. |
| HU-08 · Reportes | Reportes, `/reportes`. P. 9. | Seleccionar periodo o tipo según el formato, revisar el resultado y descargarlo en DOCX o PDF con el diseño institucional. |

En HU-02 la captura manual y la importación de PDF o DOCX usan el mismo formulario y guardado. La aplicación extrae los valores del documento y los muestra en los campos correspondientes. El tutor puede revisar o corregir los datos y confirmar el guardado. El archivo original queda asociado a la ficha cuando la importación se guarda correctamente.

## 2. Arquitectura y límites de los módulos

**Monolito modular.** Next.js con App Router, React y TypeScript sirve la interfaz y ejecuta los casos de uso en el servidor. Tailwind CSS y shadcn/ui componen la interfaz. React Hook Form y Zod comparten esquemas de entrada. Supabase aporta Auth, PostgreSQL y Storage privado. Las rutas organizan pantallas, los módulos organizan decisiones de negocio y PostgreSQL aplica integridad y acceso por fila. [Guía de despliegue de Next.js](https://nextjs.org/docs/app/getting-started/deploying) · [Auth del lado del servidor](https://supabase.com/docs/guides/auth/server-side)

```mermaid
flowchart LR
    T["Tutor"] --> UI["Pantallas Next.js"]
    UI --> CU["Casos de uso del servidor"]
    CU --> DATA["Supabase Auth, datos y archivos"]
    CU --> DOC["Generación de documentos"]
```

| Capa | Responsabilidad | Ejemplo de uso |
|---|---|---|
| Pantalla y componentes | Mostrar formulario, validaciones y confirmación. Resolver navegación y accesibilidad. | El formulario de atención usa `SelectorAlumno` y recibe un ID autorizado. |
| Entrada Next.js | Obtener sesión y parámetros, validar formato y llamar al caso de uso. | Una acción guarda la atención. Un Route Handler transmite una descarga. |
| Caso de uso | Aplicar permisos, reglas y coordinación de una operación completa. | `guardarFicha` valida el destino y confirma el cambio en base de datos. |
| Persistencia y adaptadores | Ejecutar consultas Supabase, mapear filas a contratos y llamar servicios externos. | `FichaRepository` invoca la operación SQL de guardado. |
| PostgreSQL y Storage | Aplicar relaciones, restricciones, políticas RLS y persistencia. | La política exige que el tutor tenga asignación al grupo del alumno. |

Las páginas de servidor llaman directamente a los casos de uso para lecturas. Los formularios usan acciones del servidor. Los Route Handlers atienden la importación de fichas, descargas y verificación de disponibilidad. Todas estas entradas pasan por los mismos permisos y casos de uso. Las consultas de expedientes y reportes consumen contratos de lectura. Los módulos de captura conservan sus propias escrituras.

```text
src/
  app/
    (publico)/iniciar-sesion/
    (tutor)/
      layout.tsx
      inicio/ fichas/ entrevistas/ atenciones/ seguimientos/
      canalizaciones/ expedientes/ reportes/
    api/
      fichas/importacion/route.ts
      fichas/[fichaId]/archivo/route.ts
      canalizaciones/[id]/documento/route.ts
      reportes/documento/route.ts
      salud/route.ts
  modules/
    acceso/
    alumnos/
    fichas/
    entrevistas/
    atenciones/
    seguimientos/
    canalizaciones/
    expediente/
    reportes/
  shared/
    auth/            # cliente Supabase por petición y sesión validada
    ui/              # base shadcn/ui y componentes genéricos
    errores/         # códigos comunes y mapeo seguro de errores
    fechas/          # fecha institucional y rangos
    archivos/        # adaptador de almacenamiento privado
    documentos/      # renderizador DOCX/PDF
supabase/
  migrations/
  seed.sql
docs/
  diseno-tecnico.md
  formatos/          # plantillas aprobadas sin datos personales
```

Cada módulo expone únicamente los esquemas, consultas o servicios que otro módulo necesita. Los archivos se crean según su responsabilidad, por ejemplo `atencion.schema.ts`, `atencion.service.ts`, `atencion.repository.ts` y `AtencionForm.tsx`. Los servicios, repositorios, credenciales y plantillas se mantienen del lado del servidor. Los componentes de interfaz reutilizan esquemas de entrada y DTO, que son estructuras de datos del contrato de la aplicación.

## 3. Modelo de dominio y clases propuestas

TypeScript representa las entidades persistidas con tipos o interfaces. Los nombres siguientes corresponden al diagrama de clases lógico. Un servicio con una operación y sin estado puede implementarse como una función exportada. Las interfaces de repositorio, almacenamiento y renderizado permiten probar los casos de uso con adaptadores sustitutos.

### Identidad, grupo y alumno por periodo

```mermaid
erDiagram
    TUTOR ||--o{ ASIGNACION_TUTOR : recibe
    GRUPO_PERIODO ||--o{ ASIGNACION_TUTOR : tiene
    PERIODO_ACADEMICO ||--o{ GRUPO_PERIODO : contiene
    ALUMNO ||--o{ ALUMNO_PERIODO : cursa
    GRUPO_PERIODO ||--o{ ALUMNO_PERIODO : integra
```

| Entidad | Atributos y restricciones principales |
|---|---|
| `Tutor` | `id` ligado a `auth.users.id`, `nombre`, `habilitado`. Auth administra correo y credenciales. |
| `PeriodoAcademico` | `id`, `clave` única, `nombre`, `inicio`, `fin`. Inicio menor o igual que fin. |
| `GrupoPeriodo` | `id`, `periodoId`, `claveGrupo`, `carrera`, `semestre`. Único por periodo, carrera, semestre y clave del grupo. Si existe un catálogo escolar, reutilizar sus claves. |
| `AsignacionTutor` | `tutorId`, `grupoPeriodoId`, `habilitada`. Par único tutor–grupo. La vigencia de acceso se puede administrar por asignación, incluso en periodos anteriores. |
| `Alumno` | `id`, `matricula` como texto único y normalizado, `nombreCompleto`, `correo`, `telefono`, `version`. CURP, domicilio y nacimiento requieren confirmación institucional. Los IDs son UUID y el número de control conserva ceros iniciales. |
| `AlumnoPeriodo` | `id`, `alumnoId`, `periodoId`, `grupoPeriodoId`. Una fila por alumno y periodo como supuesto inicial. FK compuesta valida que el grupo corresponda al periodo. El alta vincula con el padrón autorizado. |

**Referencia común.** HU-02 a HU-06 escriben usando `alumnoPeriodoId`. HU-07 reúne los periodos autorizados por `alumnoId`. HU-08 consulta actividades del universo autorizado y aplica filtros. Carrera, grupo y semestre se obtienen de `GrupoPeriodo`; los formularios muestran estos datos y ofrecen grupos asignados cuando se permite asociar un alumno. El cierre de un periodo conserva sus relaciones. Para el prototipo, la preparación del padrón y las asignaciones es una tarea operativa. La operación normal de HU-02 puede crear o actualizar la ficha y datos del alumno del padrón. La edición global de matrícula y los movimientos entre grupos con historial requieren definir el procedimiento institucional.

### Expediente y registros

```mermaid
erDiagram
    ALUMNO_PERIODO ||--o| FICHA_IDENTIFICACION : tiene
    ALUMNO_PERIODO ||--o{ ENTREVISTA : tiene
    ALUMNO_PERIODO ||--o{ ATENCION : tiene
    ALUMNO_PERIODO ||--o{ SEGUIMIENTO : tiene
    ALUMNO_PERIODO ||--o{ CANALIZACION : tiene
    FICHA_IDENTIFICACION ||--o| ARCHIVO_FICHA : referencia
```

| Entidad | Atributos y reglas principales |
|---|---|
| `FichaIdentificacion` | `id`, `alumnoPeriodoId` único, `promedioAnterior?`, `archivoId?`, `actualizadaPor`, `actualizadaEn`, `version`. La obligatoriedad inicial del archivo y la escala del promedio quedan pendientes de confirmar. Conservar el archivo al editar solo datos. |
| `ArchivoFicha` | `id`, `alumnoPeriodoId`, `objectKey` único, `nombreOriginal`, `mimeType`, `tamanoBytes`, `creadoPor`, `creadoEn`. La referencia de la ficha solo puede vincular un archivo de su misma inscripción. Los bytes residen en Storage privado. |
| `Entrevista` | `id`, `alumnoPeriodoId`, `tutorId`, `fecha`, `versionCuestionario`, `respuestas` estructuradas por ID de pregunta, `observaciones`, `diagnostico`, `creadaEn`. Validar respuestas con el esquema de la versión. El catálogo cerrado de preguntas se confirma con el formato de entrevista. |
| `Atencion` | `id`, `alumnoPeriodoId`, `tutorId`, `ocurridaEn` con zona horaria, `motivo`, `notasAcuerdos`, `creadaEn`. El wireframe sugiere académico, psicológico, familiar y económico. Una fila por atención. |
| `Seguimiento` | `id`, `alumnoPeriodoId`, `tutorId`, `fecha`, `avance`, `comentarios`, `creadoEn`. Cada avance es una sesión. El alcance de HU-05 define el historial por alumno. Si se requiere enlazar al caso original, agregar `atencionId` opcional con FK que exija la misma inscripción. |
| `Canalizacion` | `id`, `alumnoPeriodoId`, `tutorId`, `servicioCodigo`, `fecha`, `motivo`, `observaciones`, `estado`, `creadaEn`. Catálogo inicial de cuatro servicios con clave estable. Se guarda el estado inicial propuesto `registrada`. Los demás estados y transiciones quedan sujetos al flujo institucional. |
| `Expediente`, `ActividadTutoria`, `DatosReporte` | Modelos de lectura. `ActividadTutoria` contiene identificador, tipo, `alumnoPeriodoId`, `tutorId` y fecha de actividad. El historial se construye combinando las tablas de origen y conserva un identificador compuesto por tipo e ID. |

Las tablas de captura conservan el tutor autor y la fecha de creación, asignados por el servidor o mediante `auth.uid()` en base. Cada tabla de actividades indexa su relación con el alumno y la fecha para paginar. Indexar también las columnas usadas para asignaciones y políticas. Las entidades se preservan con claves foráneas. Se conserva el historial al deshabilitar cuentas o asignaciones.

### Servicios, puertos y contratos

La notación especifica entradas y salidas de aplicación. El tutor se obtiene de la sesión del servidor. Los tipos de capturas excluyen tutor, estado controlado por servidor y claves de almacenamiento. Los repositorios reciben el cliente autenticado de la petición y devuelven DTO, con mapeo de los nombres SQL en `snake_case` a TypeScript en `camelCase`.

| Servicio o interfaz | Contratos principales | Implementación o consumidores |
|---|---|---|
| `ServicioAcceso` | `iniciarSesion(credenciales) → SesionTutor`, `requerirTutor() → TutorActual`, `cerrarSesion()` | Supabase Auth y perfil habilitado. Lo consumen todas las historias. |
| `ServicioAlumnos` | `buscarAlumnosAsignados({q, periodoId?, cursor?}) → Pagina<AlumnoResumen>`, `obtenerAlumnoPeriodo(id) → AlumnoPeriodoResumen` | `AlumnoRepository`. Devuelve ID de alumno, ID de inscripción, matrícula, nombre, grupo y periodo. Sirve al selector, a la ficha y al expediente. |
| `ServicioFicha` | `obtenerFicha(alumnoPeriodoId) → FichaDetalle`, `prepararImportacion(alumnoPeriodoId, archivoTemporalId) → BorradorFicha`, `guardarFicha(datosNormalizados, archivoTemporalId?) → FichaDetalle`, `descargarFicha(fichaId) → Descarga` | `FichaRepository` y `AlmacenArchivos`. Devuelve ambas versiones al usuario para editar de forma concurrente. |
| `ServicioEntrevistas` | `registrarEntrevista(datos) → EntrevistaDetalle`, `listarEntrevistas(alumnoPeriodoId, filtros) → Pagina<EntrevistaDetalle>` | `EntrevistaRepository`. El formulario depende de la versión del cuestionario activa. |
| `ServicioAtenciones` | `registrarAtencion(datos) → AtencionDetalle`, `listarAtenciones(alumnoPeriodoId, filtros) → Pagina<AtencionDetalle>` | `AtencionRepository`. Conserva una fila por atención con fecha, hora y acuerdos. |
| `ServicioSeguimientos` | `registrarSeguimiento(datos) → SeguimientoDetalle`, `listarSeguimientos(alumnoPeriodoId, {desde?, hasta?, q?, cursor?}) → Pagina<SeguimientoDetalle>` | `SeguimientoRepository`. La búsqueda se aplica a avance y comentarios del alumno seleccionado. |
| `ServicioCanalizaciones` | `registrarCanalizacion(datos) → CanalizacionDetalle`, `listarCanalizaciones(alumnoPeriodoId, filtros) → Pagina<CanalizacionDetalle>`, `generarDocumento(id, formato) → Descarga` | `CanalizacionRepository` y `GeneradorDocumentos`. Plantilla seleccionada por servicio. |
| `ServicioExpediente` | `obtenerExpediente(alumnoId, periodoId?) → ExpedienteResumen`, `listarHistorial(alumnoId, filtros) → Pagina<ActividadTutoria>` | Usa lecturas de Alumnos y Ficha, consultas paginadas de los módulos de captura y `ConsultaActividades`. Carga cada pestaña conforme se solicita. |
| `ConsultaActividades` | `listar(filtros, cursor) → Pagina<ActividadTutoria>`, `resumir(filtros) → ResumenActividades` | Lectura compartida por expediente y reportes. Proyección SQL con `UNION ALL` y permisos del invocador. Las notas sensibles quedan en las pestañas protegidas de origen. |
| `ServicioReportes` | `previsualizar(filtros) → DatosReporte`, `exportar(filtros, formato) → Descarga` | Usa `ConsultaActividades` y `GeneradorDocumentos`. Los tipos de reporte determinan los datos y plantillas que corresponden. |
| `AlmacenArchivos` | `prepararCargaFicha(alumnoPeriodoId) → CargaTemporal`, `leerFicha(objectKey) → ContenidoArchivo` | Adaptador de Storage privado. La descarga resuelve primero los permisos y la ficha por ID. |
| `ExtractorFicha` | `extraer(documento) → {campos, incidencias}` | Adaptadores PDF y DOCX. Devuelve valores parciales y problemas por campo al servicio de Ficha. |
| `GeneradorDocumentos` | `renderizar({plantilla, datos, formato}) → Descarga` | Motor técnico común para HU-06 y HU-08. Cada módulo posee el mapeo de su plantilla. |

**Convenciones compartidas.** `Pagina<T>` devuelve `items` y `siguienteCursor`. Un cursor de historial usa fecha, tipo e ID según el orden de la consulta. `Descarga` devuelve nombre, tipo MIME y contenido. `formato` acepta `docx` o `pdf`. Las fechas académicas viajan como `YYYY-MM-DD` y las atenciones como fecha y hora ISO 8601 con desplazamiento. La zona institucional propuesta es `America/Mexico_City`. Los filtros por fecha incluyen ambos días en pantalla y las comparaciones con hora usan el comienzo del día siguiente como límite superior exclusivo. Se ordena por fecha de actividad y se usa un desempate fijo.

### Ejemplo de contrato entre módulos

```ts
type AlumnoResumen = {
  alumnoId: string
  alumnoPeriodoId: string
  periodoId: string
  matricula: string
  nombreCompleto: string
  grupo: string
}

type RegistrarAtencion = {
  alumnoPeriodoId: string
  operacionId: string
  ocurridaEn: string
  motivo: 'academico' | 'psicologico' | 'familiar' | 'economico'
  notasAcuerdos: string
}

type ActividadTutoria = {
  id: string
  tipo: 'entrevista' | 'atencion' | 'seguimiento' | 'canalizacion'
  alumnoPeriodoId: string
  tutorId: string
  fecha: string // Día institucional YYYY-MM-DD para historial y reportes
}
```

El selector devuelve `AlumnoResumen`. El formulario de Atenciones usa el identificador de inscripción para guardar una atención. Expediente y Reportes leen la proyección de esa fila como `ActividadTutoria`. El dato preciso de hora queda en el detalle de atención. Validar estos tipos en ejecución con los esquemas correspondientes.

## 4. Recursos reutilizables y responsables

| Recurso | Responsable | Historias consumidoras |
|---|---|---|
| Sesión, layout, navegación y componentes de formulario | Aplicación | HU-01 a HU-08 |
| Selector de alumno, búsqueda y ficha | Aplicación | HU-02 a HU-07 |
| Catálogos, asignaciones, migraciones y RLS | Base de datos, con revisión conjunta de permisos | HU-02 a HU-08 |
| Rango de fechas, tabla paginada y consulta de actividades | Aplicación, con apoyo de base de datos en consultas | HU-05, HU-07 y HU-08 |
| Almacenamiento privado, importación y revisión de valores | Aplicación | HU-02 y HU-07 |
| Generador de documentos y descargas | Aplicación | HU-06 y HU-08 |

El selector elige una inscripción dentro del periodo activo en la pantalla. La ficha y el expediente muestran el mismo encabezado de alumno. Desde expediente se puede navegar a entrevista, atención, seguimiento o canalización con la inscripción preseleccionada. En cualquiera de las entradas se valida otra vez el acceso a esa inscripción.

## 5. Flujos críticos

### Capturar o importar una ficha (HU-02)

1. **Identificar el destino.** El tutor selecciona al alumno y periodo. El servidor verifica el permiso sobre esa inscripción. En la importación, compara la matrícula como texto, conservando ceros iniciales, y coteja el periodo con el padrón. Una matrícula o periodo distintos bloquean el guardado hacia esa inscripción. El tutor puede seleccionar el expediente correcto o subir otro documento. Una lectura dudosa se señala para revisión. Los valores de carrera, grupo y semestre se cotejan con el padrón y un archivo no puede reasignar a un alumno por sí solo.
2. **Capturar o extraer.** En la web, el tutor escribe en el formulario. En la importación, el documento subido rellena automáticamente los mismos campos. El extractor distingue datos detectados, ausentes y dudosos. El archivo se registra como carga temporal privada y se vincula al tutor y a la inscripción. Se verifica tipo real y tamaño antes de procesarlo. La carga puede viajar del navegador a Storage con autorización temporal, sin pasar todo el archivo por la función web.
3. **Revisar.** El tutor confirma lo que se va a guardar y corrige solo los valores necesarios, sin volver a capturar todos los datos. Si falta un campo obligatorio, se solicita ese campo. Un opcional ausente o ilegible no borra un dato previo. Para borrar un opcional se requiere una acción explícita del formulario. El autor del guardado y su fecha provienen de la sesión y del servidor.
4. **Guardar mediante una sola operación.** El mismo `guardarFicha` normaliza, valida y comprueba permisos cualquiera sea el origen. La transacción aplica los cambios al alumno y a la ficha, verifica versiones para detectar ediciones concurrentes y, si se incluye un archivo, comprueba su vínculo con la carga temporal y lo asocia como respaldo al confirmar la operación. Cada inscripción conserva una sola ficha. El contrato de escritura recibe campos normalizados y versiones de los registros, con referencia opcional al archivo. El esquema de PostgreSQL es común a las dos entradas. Si se edita a mano sin reemplazar documento, se conserva el adjunto actual.
5. **Recuperarse de errores.** Si falla la extracción, la autorización o la transacción, la ficha anterior se conserva. El tutor puede corregir los campos marcados o reintentar. Los documentos temporales sin referencia se retiran después de verificar que no estén en proceso ni asociados a fichas.

| Documento | Estrategia de extracción |
|---|---|
| **DOCX de la plantilla AWGST** | Leer las etiquetas internas de los controles de Word, como `matricula`, `nombreCompleto` y `periodoAcademico`. Ignorar los textos de ejemplo de los controles sin rellenar. Tutor y fecha escritos en el documento pueden mostrarse durante la revisión, sin sustituir al autor y fecha del guardado. |
| **PDF con texto seleccionable** | Localizar los campos por las etiquetas y posiciones del formato genérico. Probar con PDFs exportados de Word que incluyan nombres y domicilios largos. |
| **PDF escaneado** | Detectar páginas sin texto y aplicar OCR antes de asignar los valores a los campos. Señalar lecturas ambiguas y pedir corrección cuando sea necesario. El motor de OCR y su alojamiento quedan por elegir. |

La plantilla genérica de AWGST en Word y su equivalente PDF son los formatos de referencia. Los documentos con otro diseño requieren ejemplos para validar su mapeo. La compatibilidad con Word antiguo `.doc` queda por confirmar.

### Historial del alumno

La consulta de expediente carga la ficha y navegación de pestañas por separado. Cada pestaña consulta sus registros de origen con los mismos permisos que la vista principal. En Historial, `ConsultaActividades` une entrevistas, atenciones, seguimientos y canalizaciones con un tipo y una fecha normalizados. Cuando se guarda una atención, aparece en el siguiente acceso al expediente mediante la misma consulta, sin una segunda escritura de historial. La pestaña de seguimiento también permite filtrar por fecha y texto.

### Exportar canalizaciones y reportes

- **Canalización.** La pantalla guarda primero y obtiene el ID persistido. Al descargar, el servidor verifica acceso, consulta la fila autorizada y combina alumno, tutor autor, fecha, servicio y motivo con la plantilla de ese servicio. El estado solo cambia mediante un caso de uso definido, de modo que una descarga deja intacto el registro.
- **Reporte.** Previsualización y exportación usan el mismo validador de filtros y el mismo armado de datos. El prototipo ofrece periodo académico o rango según el tipo de reporte, y un resumen como el del wireframe con conteos y listado. Cada generación calcula el resumen y el detalle a partir del mismo conjunto autorizado, antes de paginar la vista previa. Las categorías, inclusiones y columnas finales provienen de la plantilla aprobada. Si cambian registros entre vista y descarga, la descarga refleja los datos al generarla. Mostrar la fecha de generación para que se pueda verificar el corte.
- **Motor.** Probar primero una plantilla institucional DOCX con marcadores y una conversión del DOCX rellenado a PDF en el servidor, por ejemplo con LibreOffice sin interfaz. Validar fuentes, saltos, tablas y encabezados en el alojamiento elegido antes de adoptar el motor. Versionar plantillas por tipo o servicio con un conjunto de datos ficticios. Si la institución exige reproducir un PDF con estructura distinta, el mismo contrato admite un adaptador de PDF específico. La conformidad final de HU-06 y HU-08 depende de los originales oficiales.

## 6. Permisos, integridad y errores

- **Ámbito único.** Con la sesión verificada, cada operación obtiene el usuario de Auth y comprueba perfil habilitado. En filas de expediente, el acceso parte del grupo de la inscripción y exige una asignación habilitada del tutor. Una política de lectura especial de Alumno permite solo los alumnos alcanzables por esa relación. La actualización de datos comunes del alumno debe pasar por la operación de ficha aprobada para la inscripción correspondiente. Los reportes filtran todas las filas por el mismo ámbito, incluidas las agregaciones.
- **Protección en dos capas.** Validar identidad y ámbito en Next.js y aplicar RLS en PostgreSQL, incluidas las consultas de lectura agregada y las operaciones multitabla. Usar la sesión del usuario en las consultas normales y vistas con permisos del invocador. Mantener la clave administrativa fuera de la aplicación ordinaria y reservarla para tareas operativas aisladas. Probar las políticas con dos tutores de grupos distintos y un tutor deshabilitado. [RLS en Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- **Archivos y respuestas privadas.** Aplicar políticas al bucket y controlar descargas vía servidor según el expediente autorizado. Para fichas vigentes, leer solo objetos asociados y elegibles. Limitar los datos enviados a logs y reportes. Aplicar `Cache-Control: private, no-store` a respuestas sensibles y evitar caché pública o compartida de páginas privadas.
- **Errores de aplicación.** Usar `VALIDACION` con detalle por campo, `SIN_SESION` para volver a iniciar sesión, `NO_ENCONTRADO` para identificadores ausentes o fuera del ámbito del tutor, `CONFLICTO` para edición concurrente y `OPERACION_FALLIDA` para errores internos recuperables. En descargas, sus equivalentes HTTP son 400, 401, 404, 409 y 500. Los mensajes de infraestructura quedan fuera de la interfaz. El formulario conserva la captura al fallar.
- **Reintentos.** Cada alta de entrevista, atención, seguimiento o canalización envía un UUID de operación generado al comenzar el envío. Unicidad por tutor y operación en la tabla de origen. Un reintento con el mismo contenido devuelve el registro previo si sigue autorizado. Una reutilización con datos distintos devuelve conflicto. Deshabilitar el botón mientras se procesa para evitar envíos accidentales.

## 7. Responsabilidades e integración

| Responsable | Entrega |
|---|---|
| Base de datos | Esquema, restricciones, RLS y migraciones SQL en `supabase/migrations/`. Acordar con aplicación la operación transaccional de la ficha. |
| Aplicación | Implementar HU-01 a HU-08 en Next.js, incluidos los formularios, importación de fichas y exportaciones. Validar el contrato de ficha con datos ficticios. |

Versionar el esquema y sus cambios en Git. Probar las migraciones en el entorno de desarrollo. La aplicación puede probar la extracción con la plantilla genérica mientras se termina el esquema.

## 8. Alojamiento gestionado

Supabase Cloud hospeda PostgreSQL, autenticación y archivos privados. Vercel es la opción propuesta para desplegar Next.js desde Git. Render es la alternativa si el procesamiento de documentos requiere un servidor Node con contenedor propio. Verificar la importación, la exportación y las políticas de acceso en el alojamiento elegido. [Despliegue de Next.js](https://nextjs.org/docs/app/getting-started/deploying) · [Conectar a PostgreSQL de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)

```mermaid
flowchart LR
    T["Tutor"] --> N["Aplicación Next.js"]
    N --> D["Supabase Auth y PostgreSQL"]
    N --> A["Storage privado"]
    N --> E["Extractor PDF y DOCX"]
```

| Entorno | Uso |
|---|---|
| Desarrollo | Código Next.js local, base de desarrollo y archivos ficticios. |
| Integración | Aplicación desplegada del commit integrado y proyecto Supabase de pruebas. |
| Uso institucional | Instancia y datos separados cuando la escuela autorice el alojamiento, tratamiento y respaldo de expedientes. |

## 9. Verificación antes de cerrar el primer incremento

| Prueba | Resultado esperado |
|---|---|
| Acceso correcto, erróneo, cuenta deshabilitada y sesión expirada | Solo el tutor habilitado con sesión válida llega a vistas y acciones privadas. |
| Tutor A intenta leer, modificar o descargar recursos del tutor B mediante ID directo | Operaciones rechazadas en las rutas y políticas de datos. Búsqueda y conteos excluyen el grupo ajeno. |
| Misma ficha capturada en web, importada desde DOCX e importada desde PDF | Los tres caminos producen los mismos valores normalizados en alumno y ficha. La importación también vincula el original. |
| Archivo con matrícula distinta, un campo obligatorio ausente o una lectura dudosa | La aplicación identifica el problema antes de escribir. Se conserva la ficha anterior. |
| Archivo sin un campo opcional que ya tenía un valor registrado | Se conserva el dato previo. |
| Ficha con archivo inválido, caída de Storage, error de base o dos ediciones simultáneas | Se informa el error. La versión previa sigue accesible y el conflicto no sobrescribe cambios. |
| Entrevista guardada y dos atenciones del mismo alumno | Los registros reaparecen en su expediente con asociación y autor correctos. |
| Varias sesiones de seguimiento, búsqueda y paginación | El orden cronológico se conserva y los filtros se aplican al alumno elegido. |
| Canalización guardada, descarga por servicio y expediente | Estado y detalles visibles, y documento con los campos correctos en ambos formatos una vez aprobada la plantilla. |
| Reporte con rango, periodo vacío y límite de día | Los conteos corresponden al detalle autorizado y el archivo refleja los filtros. Revisar plantilla, encabezados y estructura con un ejemplo institucional. |
| Despliegue limpio y restauración de base más archivos | La web inicia, los dos tutores de prueba conservan su ámbito y una ficha de prueba se puede descargar tras la recuperación. |

### Decisiones que debe cerrar el equipo con la escuela

1. **Ficha (HU-02).** Confirmar qué campos son obligatorios y si la captura manual requiere adjunto. Preparar muestras ficticias de la plantilla rellena en DOCX, PDF exportado y PDF escaneado para validar el mapeo y fijar límites.
2. **Entrevista y seguimiento (HU-03 y HU-05).** Preguntas oficiales y si se repite la entrevista por periodo. Confirmar si una sesión de seguimiento debe vincularse con una atención específica.
3. **Canalizaciones y reportes (HU-06 y HU-08).** Obtener plantillas oficiales, ejemplos esperados por servicio y tipo de reporte, estados y responsables de cambiarlos, y verificar qué datos puede incluir cada formato.
4. **Acceso y padrón (HU-01, HU-02 y HU-07).** Confirmar quién autoriza cuentas y precarga alumnos, si existen cotutores, cómo se gestionan cambios de grupo y qué tutores conservan acceso a periodos anteriores.
5. **Piloto técnico.** Confirmar el proveedor de Next.js. Probar Auth, carga privada, extracción, guardado y exportación en el entorno elegido.

### Documentos base del proyecto

- *AMHS_7°A_STORY WRITING WORKSHOP.docx*. Historias HU-01 a HU-08 y criterios de aceptación.
- *CapsuleCorp_7°A_Wireframes.pdf*. Pantallas del tutor, pp. 1–9.
- *CapsuleCorp_7°A_Actividad_Selección y justificación de tecnologías para el Proyecto_AWGST.pdf*. Stack, condiciones técnicas y propuesta de etapas, secciones 2–7.

- *Ficha_de_Identificacion_HU02_AWGST.docx*. Plantilla genérica con campos etiquetados para importación.
