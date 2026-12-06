# Documentación de AWGST

Sistema de seguimiento de tutorías del Instituto Tecnológico Superior Zacatecas Norte (TecNM). Lo usa el tutor para
registrar a sus alumnos con la ficha de identificación y llevar sus entrevistas, atenciones, seguimientos y
canalizaciones. Desde el sistema consulta el expediente de cada alumno y genera reportes en Word y PDF.

## Cómo leer esta documentación

| Documento | Qué explica |
| --- | --- |
| [Arquitectura](arquitectura.md) | Las piezas del sistema, cómo viaja una petición, sesiones, errores y reglas comunes. Empieza aquí. |
| [Módulos](modulos.md) | Cada pantalla e historia de usuario (HU-01 a HU-08): qué archivos la forman y qué reglas aplica. |
| [Base de datos](base-de-datos.md) | Tablas, seguridad por fila (RLS), funciones `guardar_ficha` y `registrar_alumno_ficha`, Storage y scripts SQL. |
| [Documentos Word y PDF](documentos-word-pdf.md) | Cómo se llenan los formatos oficiales, cómo se convierten a PDF y cómo se lee una ficha subida. |
| [Operación](operacion.md) | Variables de entorno, desarrollo local, cuentas de tutor, despliegue en Render y pruebas. |
| [Diseño técnico v0.2](diseno-tecnico.md) | El documento de diseño acordado por el equipo (referencia original). |

El [README principal](../README.md) resume lo mismo en una página, con los comandos para arrancar.

## El sistema en una imagen

```mermaid
flowchart LR
  N[Navegador del tutor] -->|HTTPS| A[App Next.js en Render]
  A -->|sesión del tutor y clave pública| S[(Supabase: Postgres + Auth + Storage)]
  N -->|sube la ficha con su sesión| S
  A -->|DOCX a PDF| L[LibreOffice sin interfaz]
  Adm[Administrador] -->|script con clave secreta, fuera de la app| S
```

- **La app** (Next.js) arma las pantallas en el servidor, valida los datos y aplica las reglas del negocio.
- **Supabase** guarda todo. La base decide qué puede ver y escribir cada tutor con RLS y funciones, así que aunque
  alguien saltara la app no podría ver alumnos de otros tutores.
- **LibreOffice** solo se usa para convertir a PDF los formatos Word ya llenos.
- **El administrador** crea las cuentas de tutor y asigna grupos con un script aparte. La clave secreta nunca está en
  la app.

## Reglas acordadas que atraviesan todo el sistema

1. El tutor solo ve y registra información de alumnos inscritos en sus grupos asignados y habilitados.
2. El **periodo actual** se calcula con la fecha de hoy (hora de la Ciudad de México): es el último periodo cuyo inicio
   ya pasó. Solo se registra en ese periodo. Los periodos anteriores quedan de consulta en expedientes y reportes.
3. La **ficha registra al alumno nuevo**. También actualiza sus datos, pero queda bloqueada hasta elegir un alumno y
   activar "Habilitar modificación de datos".
4. Cambiar de grupo solo se permite **dentro del mismo periodo** y hacia grupos del mismo tutor.
5. La ficha, el alumno y el archivo solo se escriben con las funciones de la base, nunca con INSERT o UPDATE directos.
6. Cada captura lleva un identificador de operación para que un doble clic o un reintento no la duplique.
