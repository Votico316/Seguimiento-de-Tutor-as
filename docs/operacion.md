# Operación

## Variables de entorno

| Variable | Dónde | Para qué |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | App (`.env.local` o Render) | URL del proyecto de Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | App | Clave **pública**. Va incrustada en el código del navegador, por eso nunca debe ser la secreta |
| `SOFFICE_PATH` | App (opcional) | Ruta de LibreOffice. Si falta: `soffice` en Linux, `C:\Program Files\LibreOffice\program\soffice.exe` en Windows |
| `SUPABASE_URL` | Script del administrador (`scripts/admin/.env.admin`) | URL del proyecto |
| `SUPABASE_SECRET_KEY` | Script del administrador | Clave **secreta**. Solo en el equipo del administrador, nunca en la app ni en GitHub |

`.gitignore` excluye todos los `.env*` menos los ejemplos (`.env.example` y `scripts/admin/.env.admin.example`).

## Desarrollo local

Requisitos: Node 22, Docker (para el Supabase local) y LibreOffice (para los PDF).

```bash
npm install
npx supabase start          # levanta Auth, Postgres y Storage en Docker
npx supabase db reset       # aplica migraciones, datos de prueba y propuestas 07 y 08
npm run dev                 # http://localhost:3000
```

En `.env.local` va la URL `http://127.0.0.1:54321` y la clave pública que muestra `npx supabase status`. Cuentas de
prueba locales (contraseña `Prueba123!`): `tutor.a@awgst.test` (ISC 7.º A), `tutor.b@awgst.test` (ISC 7.º B) y
`tutor.c.deshabilitado@awgst.test` (no puede entrar).

Para trabajar contra el Supabase de la nube basta con cambiar las dos variables de `.env.local` y reiniciar.

Comandos de revisión:

| Comando | Qué revisa |
| --- | --- |
| `npm run lint` | Reglas de ESLint |
| `npm run typecheck` | Genera los tipos de rutas de Next y corre TypeScript |
| `npm run build` | Compilación de producción completa |

## Cuentas de tutor y grupos

La app no crea cuentas ni asigna grupos. Lo hace el administrador con `scripts/admin/awgst-admin.mjs`, que usa la clave
secreta y corre fuera de la app:

```bash
A="node --env-file=scripts/admin/.env.admin scripts/admin/awgst-admin.mjs"
$A crear-tutor   --correo tutor@itszn.edu.mx --nombre "Nombre Apellido"   # imprime una contraseña temporal
$A asignar-grupo --correo tutor@itszn.edu.mx --periodo 2026-AGO-DIC --carrera ISC --semestre 7 --grupo A \
                 --nombre-periodo "Agosto–Diciembre 2026" --inicio 2026-08-17 --fin 2026-12-18
$A quitar-grupo  --correo … --periodo … --carrera … --semestre … --grupo …   # deshabilita, no borra
$A deshabilitar-tutor --correo …
$A habilitar-tutor    --correo …
$A listar
```

- `crear-tutor` crea la cuenta en Supabase Auth con el correo confirmado y su fila en `tutor`.
- `asignar-grupo` crea el periodo (si se dan nombre, inicio y fin) y el grupo si no existen, y habilita la asignación.
- Los alumnos no se cargan aquí: el tutor los registra con la ficha.
- El script rechaza una clave pública por error. Si aparece `permission denied`, el proyecto no expone tablas nuevas a
  `service_role`. Se arregla una vez en el SQL Editor con:
  `GRANT SELECT, INSERT, UPDATE ON tutor, periodo_academico, grupo_periodo, asignacion_tutor TO service_role;`

Para que un tutor pueda registrar, tiene que existir un periodo cuyo inicio ya haya pasado y el tutor debe tener un
grupo asignado en él.

## Publicación en Render

El repositorio trae `Dockerfile` y `render.yaml`.

**La imagen** (`Dockerfile`, en tres etapas sobre `node:22-bookworm-slim`):

1. `deps`: instala las dependencias con `npm ci`.
2. `build`: compila con `npm run build`. Recibe la URL y la clave pública como argumentos, porque Next las incrusta en
   el código del navegador.
3. `run`: instala LibreOffice Writer sin interfaz y las fuentes, copia la salida *standalone* de Next, los archivos
   estáticos y `docs/formatos`, y arranca `node server.js` en el puerto 10000 con un usuario sin privilegios.

**Pasos en Render:**

1. New → Blueprint (o Web Service con runtime Docker) apuntando al repositorio y la rama.
2. Capturar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Render usa `/api/salud` para saber si el servicio está vivo (responde `{"estado":"ok"}`).

Si cambian las variables, hay que volver a desplegar para que se recompile el código del navegador.

## Pruebas que se hicieron

- **Base de datos:** `AWGST_base_completa_LOCAL.sql` trae 19 pruebas (RLS, `guardar_ficha`, cambio de grupo y alta de
  alumno) que pasan en una base nueva. Las propuestas 07 y 08 tienen su archivo de pruebas.
- **Pantallas:** se probó cada pantalla en un navegador automatizado contra el Supabase local: acceso, capturas,
  descargas en Word y PDF, expediente, reportes, inicio y los casos de la ficha (importación DOCX y PDF, PDF escaneado,
  bloqueo por otra matrícula, cambio de grupo, matrícula repetida, alta de alumno y alta duplicada). Esos scripts no
  forman parte del repositorio.
- **Pendiente:** probar contra el Supabase de la nube y construir la imagen de Docker en Render.

## Pendientes conocidos

- OCR para fichas escaneadas (hoy se detectan y se capturan a mano).
- Borrar documentos subidos que no quedaron ligados a una ficha (requiere una política DELETE en Storage).
- Word antiguo `.doc`: no se acepta; se pide guardarlo como `.docx` o PDF.
- `docxtemplater` está en las dependencias pero no se usa. Se puede quitar.
