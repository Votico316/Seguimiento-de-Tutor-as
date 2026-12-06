# Documentos Word y PDF

El sistema trabaja con los formatos oficiales en Word de tres formas: los **llena** (entrevista, canalización y
reporte), los **convierte a PDF** y **lee** la ficha que sube el tutor.

## Formatos oficiales

Están en `docs/formatos/`. La app los lee desde ahí en el servidor y la imagen de Docker los incluye.

| Formato | Uso |
| --- | --- |
| `Ficha_de_Identificacion_HU02_AWGST.docx` | Plantilla que llena el alumno. Se descarga desde la pantalla de la ficha (copia en `public/formatos/`) y se sube ya llena. |
| `AWGST_Entrevista_Individual_HU03.docx` | Se llena con una entrevista guardada. |
| `AWGST_Formato_Canalizacion_HU06.docx` | Se llena con una canalización guardada. |
| `AWGST_Reporte_Tutoria_HU08.docx` | Se llena con los totales y el detalle del reporte. |

Cada campo de los formatos es un **control de contenido** de Word con una etiqueta interna (`w:tag`), por ejemplo
`matricula`, `nombreCompleto` o `respuesta_01`. Esas etiquetas son el contrato entre el Word y el código: si alguien
edita un formato, tiene que conservarlas.

## Llenar un formato · `shared/documentos/controles-word.ts`

Un `.docx` es un ZIP con XML adentro. El llenado no usa ningún servicio externo:

1. `pizzip` abre el ZIP y `@xmldom/xmldom` lee `word/document.xml`.
2. `rellenarControles()` busca cada control (`w:sdt`) por su etiqueta y reemplaza su texto, conservando el formato del
   Word. Si el control mostraba el texto de ejemplo gris, se le quita ese estilo.
3. **Filas repetidas** (el detalle del reporte): la primera fila de la tabla tiene controles como
   `detalle_01_matricula`. Se usa como modelo, se clona una vez por cada actividad y se borran las filas de ejemplo.
   Si no hay datos, se escribe "Sin actividades en el rango seleccionado".
4. Se vuelve a armar el ZIP y se entrega el `.docx`.

`leerControles()` hace lo contrario: devuelve el texto de cada control. Se usa para leer las fichas subidas en Word.

## Convertir a PDF · `shared/documentos/generador.ts`

`renderizar()` llena la plantilla y, si se pidió PDF, llama a `docxAPdf()`:

1. Crea una carpeta temporal y escribe ahí el `.docx`.
2. Ejecuta LibreOffice sin interfaz:
   `soffice -env:UserInstallation=file:///…/perfil --headless --norestore --convert-to pdf --outdir <carpeta> documento.docx`
   - Cada conversión usa un **perfil temporal propio**, para no chocar con un LibreOffice abierto ni con otra
     conversión al mismo tiempo.
   - La ruta del perfil se arma con `pathToFileURL`, que produce una URL válida en Linux y en Windows. Con una ruta mal
     formada, LibreOffice en Windows dice que "bootstrap.ini está dañado".
   - Límite de 90 segundos. Si se pasa, se detiene el proceso.
3. Lee el PDF y borra la carpeta temporal.
4. Si algo falla, el tutor ve "No se pudo generar el PDF en este momento. Puedes descargar el Word." El detalle queda
   en el registro del servidor.

Ruta de LibreOffice: la variable `SOFFICE_PATH`. Si no está, se usa `soffice` en Linux o
`C:\Program Files\LibreOffice\program\soffice.exe` en Windows. En la imagen de Docker ya viene instalado, con las
fuentes Liberation, Carlito y Caladea, que miden igual que Times New Roman, Arial, Calibri y Cambria. Así el PDF
conserva el diseño del Word.

Las descargas salen por rutas `GET` (`/api/entrevistas/[id]/documento`, `/api/canalizaciones/[id]/documento`,
`/api/reportes/documento`) con `?formato=docx` o `?formato=pdf`. Cada una comprueba la sesión y que el registro sea de
los grupos del tutor, y se envía sin caché.

## Leer una ficha subida · `modules/fichas/extractor-ficha.ts`

Cuando el tutor suelta un archivo en la ficha:

1. **Tipo real.** `detectarTipo()` mira los primeros bytes, no la extensión: `%PDF` es PDF y un ZIP con
   `word/document.xml` es DOCX. Un `.doc` antiguo se rechaza con un mensaje para guardarlo como `.docx` o PDF. El
   límite es 10 MiB.
2. **DOCX.** Primero se leen los controles de contenido por etiqueta, el camino exacto. Si el alumno escribió fuera de
   los controles, se recurre a buscar por etiquetas visibles.
3. **PDF.** `unpdf` saca el texto línea por línea y se buscan las etiquetas visibles del formato ("Nombre completo",
   "CURP", "Número de control o matrícula"…), tomando el valor que sigue. Se ignoran los textos de ejemplo del formato
   y los títulos de sección.
4. **Escaneado.** Si el PDF tiene menos de 40 caracteres de texto, se considera escaneado. No se llenan campos, pero
   el archivo se puede adjuntar.
5. **Resultado.** `prepararImportacion()` (`ficha.service.ts`) devuelve un borrador con los valores, los datos
   académicos que trae el documento, un grupo sugerido y las incidencias: campos que no vienen, y valores dudosos
   (correo, teléfono, CURP o promedio con formato raro, o fecha de nacimiento calculada desde la CURP).

El archivo no se guarda en este paso. Solo se sube a Storage cuando el tutor pulsa Guardar.

### Cotejo · `modules/fichas/ficha.cotejo.ts`

Compara lo leído con el alumno o grupo de destino. El mismo código corre en el navegador (para avisar al momento) y
en el servidor (para no confiar en el navegador):

| Diferencia | Efecto |
| --- | --- |
| Otra matrícula | **Bloquea** el guardado: probablemente es la ficha de otro alumno |
| Otro periodo | **Bloquea** el guardado |
| Periodo que no se puede interpretar | Solo se marca para revisión |
| Carrera, grupo o semestre distintos | Solo se marca para revisión |

`fechaDesdeCurp()`, en el mismo archivo, calcula la fecha de nacimiento a partir de la CURP. Si el siglo que indica la
CURP da una edad poco razonable, elige la otra opción.
