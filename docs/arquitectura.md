# Arquitectura

## Tecnologías

| Pieza | Para qué se usa |
| --- | --- |
| **Next.js 16.5** (App Router, React 19, TypeScript) | Pantallas, acciones de servidor y rutas de descarga. Las pantallas se arman en el servidor. |
| **Tailwind CSS 4** | Estilos, tomados del prototipo visual. |
| **Supabase** (`@supabase/ssr`) | Base de datos PostgreSQL, inicio de sesión (Auth) y archivos (Storage). |
| **Zod 4** + **React Hook Form** | Validación de formularios, la misma en el navegador y en el servidor. |
| **pizzip** + **@xmldom/xmldom** | Leer y llenar los controles de contenido de los formatos Word. |
| **unpdf** | Sacar el texto de una ficha subida en PDF. |
| **LibreOffice** (sin interfaz) | Convertir a PDF los formatos Word ya llenos. |
| **Docker** en **Render** | Publicación: una imagen con la app y LibreOffice. |

## Carpetas

```
src/
  app/                    Rutas (cada carpeta es una URL)
    (publico)/iniciar-sesion   Pantalla de acceso
    (tutor)/…                  Pantallas del tutor; comparten el marco (layout.tsx)
    api/…                      Descargas, importación de fichas y health check
  modules/                Un módulo por tema: acceso, alumnos, fichas, entrevistas,
                          atenciones, seguimientos, canalizaciones, expediente,
                          inicio, reportes
  shared/                 Lo que usan todos los módulos
    auth/                 Clientes de Supabase y tipos de la base
    errores/              Códigos de error y respuesta común
    datos/                Paginación, reintentos y validación
    documentos/           Llenado de Word y conversión a PDF
    archivos/             Lectura del bucket privado "fichas"
    fechas/               Fechas con la zona horaria de la institución
    ui/                   Botones, campos, tablas, tarjetas y el marco del tutor
  proxy.ts                Se ejecuta antes de cada petición (renueva la sesión)
supabase/                 SQL de la base, propuestas 07 y 08, datos de prueba locales
scripts/admin/            Script del administrador (cuentas de tutor y grupos)
docs/                     Esta documentación y los formatos oficiales en Word
```

## Las capas de un módulo

Cada módulo de `src/modules` sigue el mismo orden. Cada capa solo habla con la de abajo:

```mermaid
flowchart TD
  P["Página o componente<br/>(app/(tutor)/…/page.tsx, *Form.tsx)"] --> A["Acción de servidor<br/>(*.actions.ts)"]
  A --> S["Servicio<br/>(*.service.ts + *.schema.ts)"]
  S --> R["Repositorio<br/>(*.repository.ts)"]
  R --> DB[("Supabase<br/>RLS y funciones")]
```

| Capa | Responsabilidad | Ejemplo (atenciones) |
| --- | --- | --- |
| Página / componente | Muestra datos y formularios. Los formularios validan en el navegador con el mismo esquema Zod. | `app/(tutor)/atenciones/page.tsx`, `AtencionForm.tsx` |
| Acción de servidor | Punto de entrada desde el formulario: comprueba la sesión, llama al servicio, refresca las pantallas afectadas y devuelve un `Resultado`. | `registrarAtencionAccion` |
| Servicio | Reglas del negocio: valida con Zod, comprueba que la inscripción sea del periodo actual y arma la fila. | `registrarAtencion` |
| Repositorio | Consultas a Supabase y traducción entre columnas de la base (`ocurrida_en`) y nombres de la app (`ocurridaEn`). | `insertarAtencion`, `listarAtenciones` |
| Supabase | Decide con RLS qué filas existen para ese tutor y rechaza lo que no cumple las restricciones. | Política `atencion_insertar` |

Los archivos de servicio y repositorio empiezan con `import "server-only"`. Así el compilador impide que ese código
llegue al navegador por accidente.

## Cómo viaja una petición

### Abrir una pantalla

```mermaid
sequenceDiagram
  participant N as Navegador
  participant X as proxy.ts
  participant P as Página (servidor)
  participant S as Supabase
  N->>X: GET /atenciones
  X->>S: getClaims() (verifica y renueva el token)
  alt sin sesión
    X-->>N: redirige a /iniciar-sesion?siguiente=/atenciones
  end
  X->>P: continúa
  P->>S: requerirTutor(): ¿existe en "tutor" y está habilitado?
  P->>S: obtenerAmbito(): periodo actual y grupos del tutor
  P->>S: consultas del módulo (con el RLS del tutor)
  P-->>N: HTML ya armado
```

1. **`proxy.ts`** corre antes de todo. Renueva la cookie de sesión de Supabase y manda a la pantalla de acceso a quien
   no tenga sesión. Es solo un primer filtro: cada página vuelve a comprobar.
2. **`requerirTutor()`** (`modules/acceso/acceso.service.ts`) verifica el token y busca al usuario en la tabla `tutor`.
   Si no existe o está deshabilitado, lo saca con el aviso "Tu cuenta no está autorizada". El resultado se memoriza
   durante la petición con `cache()` de React, así que se consulta una sola vez aunque varias partes lo pidan.
3. **`obtenerAmbito()`** (`modules/alumnos/ambito.service.ts`) calcula con qué trabaja el tutor:
   - el periodo actual (último periodo con `inicio <= hoy`, en hora de la Ciudad de México),
   - sus grupos de ese periodo,
   - el grupo activo, que se recuerda en la cookie `awgst_grupo` y se cambia en el selector de arriba,
   - todos sus periodos y grupos anteriores, para consultar expedientes y reportes.
4. La página llama a los servicios y devuelve el HTML. El navegador no recibe la clave de la base ni hace consultas
   propias, salvo una: subir el documento de la ficha a Storage.

### Guardar un formulario

```mermaid
sequenceDiagram
  participant F as Formulario (navegador)
  participant A as Acción de servidor
  participant V as Servicio
  participant R as Repositorio
  participant S as Supabase
  F->>F: valida con Zod y genera operacion_id
  F->>A: registrarAtencionAccion(datos)
  A->>A: requerirTutorOperacion()
  A->>V: registrarAtencion(tutor, datos)
  V->>V: valida otra vez y exige periodo actual
  V->>R: insertarAtencion(fila)
  R->>S: INSERT (RLS: ¿el alumno es de sus grupos?)
  alt ya existía ese operacion_id
    R->>S: lee el registro previo y lo compara
  end
  A-->>F: Resultado { ok, mensaje } o { ok: false, código, campos }
  F->>F: aviso "Atención registrada." o errores por campo
```

- El hook `useEnvio` (`shared/ui/use-envio.ts`) genera el `operacion_id` al empezar el envío. Si el envío falla por la
  red y el tutor vuelve a pulsar Guardar, se reutiliza el mismo ID.
- Las acciones nunca lanzan errores al navegador: `ejecutar()` los convierte en un `Resultado` con código, mensaje y
  errores por campo, y el formulario conserva lo capturado.
- Después de guardar, `revalidatePath` refresca las pantallas que muestran ese dato (expediente, inicio).

## Sesión y acceso (HU-01)

- Inicio de sesión con correo y contraseña de Supabase Auth (`iniciarSesion` en `acceso.actions.ts`). Si falla,
  siempre responde "Credenciales inválidas", sin decir si el correo existe.
- Si las credenciales son correctas pero el usuario no es tutor habilitado, se cierra la sesión de inmediato.
- No hay registro público de cuentas. Las crea el administrador con su script (ver [Operación](operacion.md)).
- La app usa solo la **clave pública** (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) y la sesión del tutor. Por eso cada
  consulta pasa por el RLS de la base.

## Errores

Todos los errores se reducen a cinco códigos (`shared/errores/errores.ts`):

| Código | HTTP | Cuándo | Mensaje para el tutor |
| --- | --- | --- | --- |
| `VALIDACION` | 400 | Datos que no cumplen las reglas | Errores por campo o el mensaje de la base |
| `SIN_SESION` | 401 | La sesión expiró | Se le manda a iniciar sesión |
| `NO_ENCONTRADO` | 404 | No existe o no es de sus grupos | "El registro no existe o no pertenece a tus grupos asignados." |
| `CONFLICTO` | 409 | Otra persona guardó antes, o un dato repetido | "Recarga para ver la versión actual." |
| `OPERACION_FALLIDA` | 500 | Cualquier otra cosa | Mensaje genérico. El detalle técnico solo va al registro del servidor. |

`desdePostgrest()` traduce los códigos de la base: `AW400`, `AW404` y `AW409` (los que lanzan las funciones del
sistema), `42501` (permiso negado), `23505` (dato único repetido) y otros. Para no revelar información, "no tienes
permiso" y "no existe" se muestran igual.

En las rutas de descarga (`app/api/…`), `respuestaError()` devuelve el mismo código como JSON con su estado HTTP.

## Otras reglas comunes

- **Reintentos sin duplicados.** Entrevistas, atenciones, seguimientos y canalizaciones tienen un índice único
  `(tutor_id, operacion_id)`. Si llega un `operacion_id` repetido, `resolverReintento()` devuelve el registro previo si
  los datos coinciden, o responde `CONFLICTO` si son distintos.
- **Edición concurrente de la ficha.** El alumno y la ficha tienen un número de `version`. Se guarda solo si la versión
  enviada es la actual; si alguien guardó antes, aparece "Cargar la versión actual".
- **Paginación.** Las listas usan un cursor con fecha e ID (`shared/datos/cursor.ts`), que no se descuadra cuando
  llegan registros nuevos.
- **Sin caché.** Las páginas y descargas se envían con `Cache-Control: private, no-store`, porque contienen datos
  personales.
- **Fechas.** Se trabaja en la zona `America/Mexico_City` (`shared/fechas/fechas.ts`), tanto para "hoy" como para
  mostrar fechas.

## Interfaz

- El marco del tutor (`shared/ui/plantilla/marco-tutor.tsx`) tiene el menú lateral con las secciones, la barra
  superior con el selector de grupo y el periodo actual fijo, y el menú del usuario con "Cerrar sesión".
- Los componentes base (`Boton`, `Campo`, `Entrada`, `Selector`, `Tabla`, `Tarjeta`, `Aviso`) están en `shared/ui` y
  siguen los colores y medidas del prototipo.
- Los avisos flotantes ("Ficha guardada.", "Atención registrada.") salen de `aviso-flotante.tsx`.
