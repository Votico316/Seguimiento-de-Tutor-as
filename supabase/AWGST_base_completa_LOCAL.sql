-- AWGST · Script completo para PostgreSQL LOCAL (00 a 05, con 07 y 08 integrados)
-- Pegar en el Query Tool de la base awgst_pruebas y ejecutar con F5.
-- NO usar en Supabase (incluye la simulación de auth y storage); para
-- Supabase usar AWGST_base_completa_SUPABASE.sql.
--
-- Cambios respecto al script anterior (acordados con el equipo):
--   · guardar_ficha (03) incluye la propuesta 07 revisada: corregir la
--     matrícula y cambiar de grupo solo dentro del mismo periodo y solo en
--     el periodo actual.
--   · Nueva función privado.periodo_actual(): último periodo que ya inició
--     según la fecha de hoy en America/Mexico_City.
--   · Nueva función registrar_alumno_ficha (08): la ficha registra al
--     alumno nuevo (alumno + inscripción + ficha) en un grupo del tutor del
--     periodo actual.
--   · Al final, pruebas de 07 y 08 además de las 9 de 05.
--   · Tablas, RLS, datos de prueba y pruebas 1 a 9 no cambian.

BEGIN;  -- crea toda la estructura en una transacción


-- =====================================================================
-- AWGST · 00_simular_supabase_SOLO_LOCAL.sql
-- ---------------------------------------------------------------------
-- SOLO PARA EL POSTGRESQL LOCAL (pgAdmin). NO EJECUTAR EN SUPABASE.
-- Supabase ya trae el esquema auth, auth.users, auth.uid(), los roles
-- anon / authenticated y el esquema storage. Este archivo los imita para
-- poder probar las políticas RLS y guardar_ficha en una base local.
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS auth;

-- Versión mínima de la tabla de usuarios de Supabase Auth
CREATE TABLE IF NOT EXISTS auth.users (
  id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL
);

-- auth.uid(): id del usuario con sesión (igual que en Supabase:
-- lee request.jwt.claim.sub o el "sub" de request.jwt.claims)
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

-- Roles que usa Supabase
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA auth TO authenticated, anon;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;

-- Versión mínima de Supabase Storage: solo las columnas que usa guardar_ficha.
-- En Supabase, cada archivo subido queda como una fila en storage.objects;
-- aquí las pruebas insertan esas filas a mano para simular una carga.
CREATE SCHEMA IF NOT EXISTS storage;

CREATE TABLE IF NOT EXISTS storage.buckets (
  id      text PRIMARY KEY,
  name    text NOT NULL,
  public  boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS storage.objects (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id   text REFERENCES storage.buckets (id),
  name        text,                 -- ruta: {alumno_periodo_id}/{uuid}.pdf
  owner       uuid,                 -- columna antigua de Supabase (se conserva por compatibilidad)
  owner_id    text,                 -- id del usuario que subió el archivo
  metadata    jsonb,                -- {"mimetype": "...", "size": 123}
  created_at  timestamptz DEFAULT now(),
  UNIQUE (bucket_id, name)
);

INSERT INTO storage.buckets (id, name, public) VALUES ('fichas', 'fichas', false)
ON CONFLICT (id) DO NOTHING;

-- Usuarios de prueba (en Supabase se crean desde Authentication → Users)
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'tutor.a@awgst.test'),
  ('22222222-2222-2222-2222-222222222222', 'tutor.b@awgst.test'),
  ('33333333-3333-3333-3333-333333333333', 'tutor.c.deshabilitado@awgst.test')
ON CONFLICT (id) DO NOTHING;


-- =====================================================================
-- AWGST · 01_esquema.sql
-- Tablas, restricciones, índices y vista de actividades.
-- Basado en "Diseño técnico del Sistema de Tutorías AWGST" v0.2.
-- Compatible con PostgreSQL 17 / Supabase. Requiere que exista auth.users
-- (en local: ejecutar antes 00_simular_supabase_SOLO_LOCAL.sql).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Identidad, periodo, grupo y alumno
-- ---------------------------------------------------------------------

-- Tutor: perfil ligado a la cuenta de Supabase Auth
CREATE TABLE tutor (
  id          uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE RESTRICT,
  nombre      text NOT NULL CHECK (btrim(nombre) <> ''),
  habilitado  boolean NOT NULL DEFAULT true,
  creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE periodo_academico (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave   text NOT NULL UNIQUE CHECK (btrim(clave) <> ''),   -- ej. '2026-AGO-DIC'
  nombre  text NOT NULL,
  inicio  date NOT NULL,
  fin     date NOT NULL,
  CONSTRAINT periodo_fechas_ck CHECK (inicio <= fin)
);

CREATE TABLE grupo_periodo (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  periodo_id   uuid NOT NULL REFERENCES periodo_academico (id) ON DELETE RESTRICT,
  clave_grupo  text NOT NULL CHECK (btrim(clave_grupo) <> ''),
  carrera      text NOT NULL CHECK (btrim(carrera) <> ''),
  semestre     smallint NOT NULL CHECK (semestre BETWEEN 1 AND 14),
  CONSTRAINT grupo_periodo_uk UNIQUE (periodo_id, carrera, semestre, clave_grupo),
  CONSTRAINT grupo_periodo_id_periodo_uk UNIQUE (id, periodo_id)  -- para la FK compuesta
);

CREATE TABLE asignacion_tutor (
  tutor_id          uuid NOT NULL REFERENCES tutor (id) ON DELETE RESTRICT,
  grupo_periodo_id  uuid NOT NULL REFERENCES grupo_periodo (id) ON DELETE RESTRICT,
  habilitada        boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tutor_id, grupo_periodo_id)
);
CREATE INDEX asignacion_tutor_grupo_ix ON asignacion_tutor (grupo_periodo_id);

CREATE TABLE alumno (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Texto para conservar ceros iniciales. Se guarda normalizada: sin
  -- espacios en los extremos y en mayúsculas.
  matricula        text NOT NULL UNIQUE
                   CHECK (matricula <> '' AND matricula = upper(btrim(matricula))),
  nombre_completo  text NOT NULL CHECK (btrim(nombre_completo) <> ''),
  correo           text,
  telefono         text,
  -- CURP: 18 caracteres en mayúsculas (4 letras, 6 dígitos de fecha, sexo H/M/X,
  -- 5 letras, 1 letra o dígito y 1 dígito). Opcional, pero única si se captura.
  curp             text UNIQUE
                   CHECK (curp ~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[A-Z0-9][0-9]$'),
  domicilio        text,
  fecha_nacimiento date CHECK (fecha_nacimiento >= DATE '1900-01-01'),
  version          integer NOT NULL DEFAULT 1,
  actualizado_en   timestamptz NOT NULL DEFAULT now()
);

-- Inscripción del alumno en un periodo (referencia común de HU-02 a HU-06)
CREATE TABLE alumno_periodo (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_id         uuid NOT NULL REFERENCES alumno (id) ON DELETE RESTRICT,
  periodo_id        uuid NOT NULL REFERENCES periodo_academico (id) ON DELETE RESTRICT,
  grupo_periodo_id  uuid NOT NULL,
  CONSTRAINT alumno_periodo_uk UNIQUE (alumno_id, periodo_id),   -- una fila por alumno y periodo
  -- El grupo debe pertenecer al mismo periodo de la inscripción
  CONSTRAINT alumno_periodo_grupo_fk FOREIGN KEY (grupo_periodo_id, periodo_id)
    REFERENCES grupo_periodo (id, periodo_id) ON DELETE RESTRICT
);
CREATE INDEX alumno_periodo_grupo_ix ON alumno_periodo (grupo_periodo_id);
CREATE INDEX alumno_periodo_periodo_ix ON alumno_periodo (periodo_id);

-- ---------------------------------------------------------------------
-- 2. Ficha de identificación (HU-02)
-- ---------------------------------------------------------------------

CREATE TABLE archivo_ficha (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_periodo_id  uuid NOT NULL REFERENCES alumno_periodo (id) ON DELETE RESTRICT,
  object_key         text NOT NULL UNIQUE,   -- ruta en Storage: {alumno_periodo_id}/{uuid}.pdf
  nombre_original    text NOT NULL,
  mime_type          text NOT NULL CHECK (mime_type IN (
                       'application/pdf',
                       'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  tamano_bytes       bigint NOT NULL CHECK (tamano_bytes > 0 AND tamano_bytes <= 10485760), -- 10 MiB
  creado_por         uuid NOT NULL DEFAULT auth.uid() REFERENCES tutor (id),
  creado_en          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT archivo_ficha_id_ap_uk UNIQUE (id, alumno_periodo_id)  -- para la FK compuesta
);
CREATE INDEX archivo_ficha_ap_ix ON archivo_ficha (alumno_periodo_id);

CREATE TABLE ficha_identificacion (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_periodo_id  uuid NOT NULL UNIQUE REFERENCES alumno_periodo (id) ON DELETE RESTRICT,
  promedio_anterior  numeric(5,2) CHECK (promedio_anterior >= 0),  -- escala pendiente de confirmar
  archivo_id         uuid,
  actualizada_por    uuid NOT NULL DEFAULT auth.uid() REFERENCES tutor (id),
  actualizada_en     timestamptz NOT NULL DEFAULT now(),
  version            integer NOT NULL DEFAULT 1,
  -- El archivo solo puede ser de la misma inscripción (si archivo_id es NULL no se valida)
  CONSTRAINT ficha_archivo_fk FOREIGN KEY (archivo_id, alumno_periodo_id)
    REFERENCES archivo_ficha (id, alumno_periodo_id) ON DELETE RESTRICT
);

-- ---------------------------------------------------------------------
-- 3. Registros de tutoría (HU-03 a HU-06)
--    Todas guardan tutor autor, fecha de creación y operacion_id para
--    reintentos (único por tutor).
-- ---------------------------------------------------------------------

CREATE TABLE entrevista (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_periodo_id     uuid NOT NULL REFERENCES alumno_periodo (id) ON DELETE RESTRICT,
  tutor_id              uuid NOT NULL DEFAULT auth.uid() REFERENCES tutor (id),
  operacion_id          uuid NOT NULL,
  fecha                 date NOT NULL,
  version_cuestionario  text NOT NULL,
  respuestas            jsonb NOT NULL DEFAULT '{}'::jsonb
                        CHECK (jsonb_typeof(respuestas) = 'object'),  -- {"id_pregunta": respuesta}
  observaciones         text,
  diagnostico           text,
  creada_en             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entrevista_operacion_uk UNIQUE (tutor_id, operacion_id)
);
CREATE INDEX entrevista_ap_fecha_ix ON entrevista (alumno_periodo_id, fecha DESC, id);

CREATE TABLE atencion (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_periodo_id  uuid NOT NULL REFERENCES alumno_periodo (id) ON DELETE RESTRICT,
  tutor_id           uuid NOT NULL DEFAULT auth.uid() REFERENCES tutor (id),
  operacion_id       uuid NOT NULL,
  ocurrida_en        timestamptz NOT NULL,   -- fecha y hora con zona horaria
  motivo             text NOT NULL CHECK (motivo IN ('academico', 'psicologico', 'familiar', 'economico')),
  notas_acuerdos     text NOT NULL,
  creada_en          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT atencion_operacion_uk UNIQUE (tutor_id, operacion_id)
);
CREATE INDEX atencion_ap_fecha_ix ON atencion (alumno_periodo_id, ocurrida_en DESC, id);

CREATE TABLE seguimiento (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_periodo_id  uuid NOT NULL REFERENCES alumno_periodo (id) ON DELETE RESTRICT,
  tutor_id           uuid NOT NULL DEFAULT auth.uid() REFERENCES tutor (id),
  operacion_id       uuid NOT NULL,
  fecha              date NOT NULL,
  avance             text NOT NULL,
  comentarios        text,
  creado_en          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seguimiento_operacion_uk UNIQUE (tutor_id, operacion_id)
  -- Pendiente: atencion_id opcional si la escuela pide ligar el seguimiento a una atención.
);
CREATE INDEX seguimiento_ap_fecha_ix ON seguimiento (alumno_periodo_id, fecha DESC, id);

-- Catálogo de servicios de canalización (clave estable)
CREATE TABLE servicio_canalizacion (
  codigo  text PRIMARY KEY,
  nombre  text NOT NULL,
  activo  boolean NOT NULL DEFAULT true
);

CREATE TABLE canalizacion (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_periodo_id  uuid NOT NULL REFERENCES alumno_periodo (id) ON DELETE RESTRICT,
  tutor_id           uuid NOT NULL DEFAULT auth.uid() REFERENCES tutor (id),
  operacion_id       uuid NOT NULL,
  servicio_codigo    text NOT NULL REFERENCES servicio_canalizacion (codigo),
  fecha              date NOT NULL,
  motivo             text NOT NULL,
  observaciones      text,
  -- Estado inicial 'registrada'. Los demás estados y transiciones dependen
  -- del flujo institucional: agregarlos al CHECK cuando se confirmen.
  estado             text NOT NULL DEFAULT 'registrada' CHECK (estado IN ('registrada')),
  creada_en          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT canalizacion_operacion_uk UNIQUE (tutor_id, operacion_id)
);
CREATE INDEX canalizacion_ap_fecha_ix ON canalizacion (alumno_periodo_id, fecha DESC, id);

-- ---------------------------------------------------------------------
-- 4. Vista de lectura: historial de actividades (HU-07 y HU-08)
--    security_invoker = true → aplica el RLS del usuario que consulta.
--    No incluye notas sensibles: solo tipo, inscripción, tutor y fecha.
-- ---------------------------------------------------------------------

CREATE VIEW actividad_tutoria WITH (security_invoker = true) AS
  SELECT id, 'entrevista'::text AS tipo, alumno_periodo_id, tutor_id, fecha
    FROM entrevista
  UNION ALL
  SELECT id, 'atencion', alumno_periodo_id, tutor_id,
         (ocurrida_en AT TIME ZONE 'America/Mexico_City')::date
    FROM atencion
  UNION ALL
  SELECT id, 'seguimiento', alumno_periodo_id, tutor_id, fecha
    FROM seguimiento
  UNION ALL
  SELECT id, 'canalizacion', alumno_periodo_id, tutor_id, fecha
    FROM canalizacion;

-- ---------------------------------------------------------------------
-- 5. Permisos de tabla para usuarios con sesión.
--    (Supabase ya no expone tablas nuevas a la API por defecto, así que
--    se otorgan explícitamente. El RLS de 02_rls.sql decide qué filas.)
--    anon (sin sesión) no recibe ningún permiso.
-- ---------------------------------------------------------------------

-- Primero se quita cualquier permiso por defecto (Supabase puede otorgarlos
-- a anon y authenticated al crear tablas) y luego se da solo lo necesario.
REVOKE ALL ON tutor, periodo_academico, grupo_periodo, asignacion_tutor, alumno,
              alumno_periodo, archivo_ficha, ficha_identificacion, entrevista,
              atencion, seguimiento, servicio_canalizacion, canalizacion,
              actividad_tutoria
  FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;

-- Lectura (el RLS de 02_rls.sql decide qué filas)
GRANT SELECT ON tutor, periodo_academico, grupo_periodo, asignacion_tutor,
                servicio_canalizacion, alumno, alumno_periodo, archivo_ficha,
                ficha_identificacion, entrevista, atencion, seguimiento,
                canalizacion, actividad_tutoria
  TO authenticated;

-- Altas de registros de tutoría
GRANT INSERT ON entrevista, atencion, seguimiento, canalizacion TO authenticated;

-- alumno, ficha_identificacion y archivo_ficha NO tienen INSERT ni UPDATE
-- directos: solo se escriben mediante la función guardar_ficha (03_funciones.sql).


-- =====================================================================
-- AWGST · 02_rls.sql
-- Funciones de permiso y políticas de seguridad por fila (RLS).
-- Regla única: un tutor HABILITADO ve y registra solo lo de los alumnos
-- inscritos en grupos donde tiene una asignación HABILITADA.
-- =====================================================================

-- Las funciones de permiso van en un esquema aparte para que Supabase no
-- las publique en la API. Son SECURITY DEFINER para poder consultar las
-- tablas de asignación sin que el propio RLS se llame en bucle.
CREATE SCHEMA IF NOT EXISTS privado;
GRANT USAGE ON SCHEMA privado TO authenticated;

-- ¿El usuario con sesión es un tutor habilitado?
CREATE OR REPLACE FUNCTION privado.es_tutor_habilitado()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tutor t
     WHERE t.id = auth.uid() AND t.habilitado
  )
$$;

-- ¿El tutor tiene asignación habilitada en ese grupo?
CREATE OR REPLACE FUNCTION privado.puede_ver_grupo(p_grupo_periodo_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT privado.es_tutor_habilitado() AND EXISTS (
    SELECT 1 FROM public.asignacion_tutor a
     WHERE a.tutor_id = auth.uid()
       AND a.grupo_periodo_id = p_grupo_periodo_id
       AND a.habilitada
  )
$$;

-- ¿El tutor puede ver/registrar sobre esa inscripción (alumno_periodo)?
CREATE OR REPLACE FUNCTION privado.puede_ver_inscripcion(p_alumno_periodo_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT privado.es_tutor_habilitado() AND EXISTS (
    SELECT 1
      FROM public.alumno_periodo ap
      JOIN public.asignacion_tutor a ON a.grupo_periodo_id = ap.grupo_periodo_id
     WHERE ap.id = p_alumno_periodo_id
       AND a.tutor_id = auth.uid()
       AND a.habilitada
  )
$$;

-- ¿El tutor puede ver a ese alumno (en cualquier periodo autorizado)?
CREATE OR REPLACE FUNCTION privado.puede_ver_alumno(p_alumno_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT privado.es_tutor_habilitado() AND EXISTS (
    SELECT 1
      FROM public.alumno_periodo ap
      JOIN public.asignacion_tutor a ON a.grupo_periodo_id = ap.grupo_periodo_id
     WHERE ap.alumno_id = p_alumno_id
       AND a.tutor_id = auth.uid()
       AND a.habilitada
  )
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA privado FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA privado TO authenticated;

-- ---------------------------------------------------------------------
-- Activar RLS en todas las tablas
-- ---------------------------------------------------------------------
ALTER TABLE tutor                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE periodo_academico     ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo_periodo         ENABLE ROW LEVEL SECURITY;
ALTER TABLE asignacion_tutor      ENABLE ROW LEVEL SECURITY;
ALTER TABLE alumno                ENABLE ROW LEVEL SECURITY;
ALTER TABLE alumno_periodo        ENABLE ROW LEVEL SECURITY;
ALTER TABLE archivo_ficha         ENABLE ROW LEVEL SECURITY;
ALTER TABLE ficha_identificacion  ENABLE ROW LEVEL SECURITY;
ALTER TABLE entrevista            ENABLE ROW LEVEL SECURITY;
ALTER TABLE atencion              ENABLE ROW LEVEL SECURITY;
ALTER TABLE seguimiento           ENABLE ROW LEVEL SECURITY;
ALTER TABLE servicio_canalizacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE canalizacion          ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- Catálogos e identidad
-- ---------------------------------------------------------------------
CREATE POLICY tutor_ver_propio ON tutor
  FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY periodo_ver ON periodo_academico
  FOR SELECT TO authenticated
  USING (privado.es_tutor_habilitado());

CREATE POLICY grupo_ver_asignado ON grupo_periodo
  FOR SELECT TO authenticated
  USING (privado.puede_ver_grupo(id));

CREATE POLICY asignacion_ver_propia ON asignacion_tutor
  FOR SELECT TO authenticated
  USING (tutor_id = auth.uid() AND privado.es_tutor_habilitado());

CREATE POLICY servicio_ver ON servicio_canalizacion
  FOR SELECT TO authenticated
  USING (privado.es_tutor_habilitado());

-- ---------------------------------------------------------------------
-- Alumno e inscripción
-- ---------------------------------------------------------------------
CREATE POLICY alumno_ver ON alumno
  FOR SELECT TO authenticated
  USING (privado.puede_ver_alumno(id));

-- Sin política de UPDATE: los datos del alumno solo cambian con guardar_ficha.

CREATE POLICY alumno_periodo_ver ON alumno_periodo
  FOR SELECT TO authenticated
  USING (privado.puede_ver_grupo(grupo_periodo_id));

-- ---------------------------------------------------------------------
-- Ficha y archivo: solo lectura. Las escrituras pasan exclusivamente por
-- guardar_ficha (03_funciones.sql), que comprueba el permiso por sí misma.
-- ---------------------------------------------------------------------
CREATE POLICY archivo_ver ON archivo_ficha
  FOR SELECT TO authenticated
  USING (privado.puede_ver_inscripcion(alumno_periodo_id));

CREATE POLICY ficha_ver ON ficha_identificacion
  FOR SELECT TO authenticated
  USING (privado.puede_ver_inscripcion(alumno_periodo_id));

-- ---------------------------------------------------------------------
-- Registros de tutoría: ver y dar de alta (no hay edición ni borrado)
-- ---------------------------------------------------------------------
CREATE POLICY entrevista_ver ON entrevista
  FOR SELECT TO authenticated
  USING (privado.puede_ver_inscripcion(alumno_periodo_id));
CREATE POLICY entrevista_insertar ON entrevista
  FOR INSERT TO authenticated
  WITH CHECK (privado.puede_ver_inscripcion(alumno_periodo_id) AND tutor_id = auth.uid());

CREATE POLICY atencion_ver ON atencion
  FOR SELECT TO authenticated
  USING (privado.puede_ver_inscripcion(alumno_periodo_id));
CREATE POLICY atencion_insertar ON atencion
  FOR INSERT TO authenticated
  WITH CHECK (privado.puede_ver_inscripcion(alumno_periodo_id) AND tutor_id = auth.uid());

CREATE POLICY seguimiento_ver ON seguimiento
  FOR SELECT TO authenticated
  USING (privado.puede_ver_inscripcion(alumno_periodo_id));
CREATE POLICY seguimiento_insertar ON seguimiento
  FOR INSERT TO authenticated
  WITH CHECK (privado.puede_ver_inscripcion(alumno_periodo_id) AND tutor_id = auth.uid());

CREATE POLICY canalizacion_ver ON canalizacion
  FOR SELECT TO authenticated
  USING (privado.puede_ver_inscripcion(alumno_periodo_id));
CREATE POLICY canalizacion_insertar ON canalizacion
  FOR INSERT TO authenticated
  WITH CHECK (privado.puede_ver_inscripcion(alumno_periodo_id) AND tutor_id = auth.uid()
              AND estado = 'registrada');


-- =====================================================================
-- AWGST · 03_funciones.sql
-- guardar_ficha: ÚNICA vía para escribir la ficha (HU-02).
-- La usan tanto la captura manual como la importación de PDF/DOCX.
-- En Supabase se llama desde la app con: supabase.rpc('guardar_ficha', {...})
-- =====================================================================
--
-- Por qué SECURITY DEFINER: el tutor NO tiene permiso de INSERT/UPDATE
-- directo sobre alumno, ficha_identificacion ni archivo_ficha (ver
-- 01_esquema.sql y 02_rls.sql). La función corre con los permisos de su
-- dueño y por eso SÍ puede escribir, pero solo después de comprobar ella
-- misma que el tutor con sesión tiene acceso a la inscripción. Así el
-- guardado conjunto y el control de versiones no se pueden saltar.
--
-- Códigos de error (SQLSTATE) para que la app los traduzca:
--   AW400 → VALIDACION      AW404 → NO_ENCONTRADO      AW409 → CONFLICTO
--
-- Parámetros:
--   p_version_alumno  : versión de alumno que leyó la pantalla (obligatoria).
--   p_version_ficha   : versión de la ficha que leyó la pantalla;
--                       NULL si la ficha todavía no existe (alta).
--   p_object_key      : ruta del archivo YA SUBIDO al bucket privado
--                       "fichas": {alumno_periodo_id}/{uuid}.pdf o .docx.
--                       NULL conserva el adjunto actual.
--   p_nombre_original : nombre con el que el tutor subió el archivo.
--   p_matricula       : (07) NULL conserva la matrícula; si viene, se
--                       normaliza y no puede quedar vacía ni repetirse.
--   p_grupo_periodo_id: (07) NULL conserva el grupo; si viene, debe ser un
--                       grupo del mismo tutor, del MISMO periodo de la
--                       inscripción y solo en el periodo actual. Carrera y
--                       semestre se toman del grupo.
--
-- Validación del adjunto: el objeto debe existir en storage.objects, estar
-- en el bucket "fichas", dentro de la carpeta de ESA inscripción y haber
-- sido subido por el MISMO tutor que guarda. Si algo no cuadra, se aborta
-- todo y la ficha y su adjunto anterior quedan intactos.
--
-- CURP: se guarda en mayúsculas y sin espacios; debe tener formato válido y
-- no puede repetirse en otro alumno. Fecha de nacimiento: no futura.
--
-- La app ya debe mandar los valores finales: si un opcional venía vacío en
-- la importación, la app conserva el valor previo antes de llamar aquí.

-- Periodo actual: el último periodo que ya inició según la fecha de
-- hoy en la zona institucional (entre periodos se conserva el anterior
-- hasta que empiece el siguiente). Lo usan 07 y 08.
CREATE OR REPLACE FUNCTION privado.periodo_actual()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id
    FROM public.periodo_academico p
   WHERE p.inicio <= (now() AT TIME ZONE 'America/Mexico_City')::date
   ORDER BY p.inicio DESC
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION privado.periodo_actual() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION privado.periodo_actual() TO authenticated;

CREATE OR REPLACE FUNCTION public.guardar_ficha(
  p_alumno_periodo_id  uuid,
  p_nombre_completo    text,
  p_correo             text,
  p_telefono           text,
  p_curp               text,
  p_domicilio          text,
  p_fecha_nacimiento   date,
  p_promedio_anterior  numeric,
  p_version_alumno     integer,
  p_version_ficha      integer DEFAULT NULL,
  p_object_key         text    DEFAULT NULL,
  p_nombre_original    text    DEFAULT NULL,
  p_matricula          text    DEFAULT NULL,  -- NUEVO: NULL conserva la matrícula actual
  p_grupo_periodo_id   uuid    DEFAULT NULL   -- NUEVO: NULL conserva el grupo actual
)
RETURNS TABLE (ficha_id uuid, version_ficha integer, version_alumno integer, archivo_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_tutor       uuid := auth.uid();
  v_alumno_id   uuid;
  v_ver_alumno  integer;
  v_ficha_id    uuid;
  v_ver_ficha   integer;
  v_archivo_id  uuid;
  v_meta        jsonb;
  v_owner       text;
  v_mime        text;
  v_size        bigint;
  v_arch_ap     uuid;
  v_curp        text := nullif(upper(btrim(p_curp)), '');
  v_matricula   text := upper(btrim(p_matricula));
  v_periodo_act uuid;
  v_grupo_act   uuid;
  v_periodo_dst uuid;
BEGIN
  -- 1. Permiso sobre la inscripción (también exige tutor habilitado)
  IF v_tutor IS NULL OR NOT privado.puede_ver_inscripcion(p_alumno_periodo_id) THEN
    RAISE EXCEPTION 'NO_ENCONTRADO: inscripción inexistente o fuera del ámbito del tutor'
      USING ERRCODE = 'AW404';
  END IF;

  -- 2. Validaciones básicas
  IF p_nombre_completo IS NULL OR btrim(p_nombre_completo) = '' THEN
    RAISE EXCEPTION 'VALIDACION: nombre_completo es obligatorio' USING ERRCODE = 'AW400';
  END IF;
  IF p_version_alumno IS NULL THEN
    RAISE EXCEPTION 'VALIDACION: falta p_version_alumno' USING ERRCODE = 'AW400';
  END IF;
  IF v_curp IS NOT NULL AND v_curp !~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[A-Z0-9][0-9]$' THEN
    RAISE EXCEPTION 'VALIDACION: la CURP no tiene un formato válido' USING ERRCODE = 'AW400';
  END IF;
  IF p_fecha_nacimiento IS NOT NULL
     AND (p_fecha_nacimiento > current_date OR p_fecha_nacimiento < DATE '1900-01-01') THEN
    RAISE EXCEPTION 'VALIDACION: la fecha de nacimiento no es válida' USING ERRCODE = 'AW400';
  END IF;
  IF v_curp IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.alumno x
        JOIN public.alumno_periodo ap ON ap.id = p_alumno_periodo_id
       WHERE x.curp = v_curp AND x.id <> ap.alumno_id) THEN
    RAISE EXCEPTION 'VALIDACION: esa CURP ya está registrada en otro alumno' USING ERRCODE = 'AW400';
  END IF;

  -- 2b. NUEVO · Matrícula: normalizada, no vacía y única
  IF p_matricula IS NOT NULL THEN
    IF v_matricula = '' THEN
      RAISE EXCEPTION 'VALIDACION: la matrícula no puede quedar vacía' USING ERRCODE = 'AW400';
    END IF;
    IF EXISTS (
         SELECT 1 FROM public.alumno x
          JOIN public.alumno_periodo ap ON ap.id = p_alumno_periodo_id
         WHERE x.matricula = v_matricula AND x.id <> ap.alumno_id) THEN
      RAISE EXCEPTION 'VALIDACION: esa matrícula ya está registrada en otro alumno' USING ERRCODE = 'AW400';
    END IF;
  END IF;

  -- 2c. NUEVO · Cambio de grupo: solo a un grupo con asignación habilitada del
  --     mismo tutor, del MISMO periodo de la inscripción y solo en el periodo
  --     actual. Carrera y semestre se toman del grupo destino.
  IF p_grupo_periodo_id IS NOT NULL THEN
    SELECT ap.periodo_id, ap.grupo_periodo_id INTO v_periodo_act, v_grupo_act
      FROM public.alumno_periodo ap WHERE ap.id = p_alumno_periodo_id;

    IF p_grupo_periodo_id <> v_grupo_act THEN
      IF NOT privado.puede_ver_grupo(p_grupo_periodo_id) THEN
        RAISE EXCEPTION 'VALIDACION: el grupo destino no está asignado a este tutor' USING ERRCODE = 'AW400';
      END IF;
      SELECT g.periodo_id INTO v_periodo_dst FROM public.grupo_periodo g WHERE g.id = p_grupo_periodo_id;
      IF v_periodo_dst IS DISTINCT FROM v_periodo_act THEN
        RAISE EXCEPTION 'VALIDACION: solo se puede cambiar de grupo dentro del mismo periodo' USING ERRCODE = 'AW400';
      END IF;
      IF v_periodo_act IS DISTINCT FROM privado.periodo_actual() THEN
        RAISE EXCEPTION 'VALIDACION: solo se puede cambiar de grupo en el periodo actual' USING ERRCODE = 'AW400';
      END IF;
    END IF;
  END IF;

  -- 3. Adjunto nuevo: verificar que exista en Storage y sea una carga autorizada
  IF p_object_key IS NOT NULL THEN
    IF p_object_key !~ '^[^/]+/[^/]+$'
       OR split_part(p_object_key, '/', 1) <> p_alumno_periodo_id::text THEN
      RAISE EXCEPTION 'VALIDACION: el archivo debe estar en la carpeta de esta inscripción'
        USING ERRCODE = 'AW400';
    END IF;

    SELECT o.metadata, coalesce(o.owner_id, o.owner::text)
      INTO v_meta, v_owner
      FROM storage.objects o
     WHERE o.bucket_id = 'fichas'
       AND o.name = p_object_key;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'VALIDACION: el archivo no existe en Storage (bucket fichas)'
        USING ERRCODE = 'AW400';
    END IF;
    IF v_owner IS DISTINCT FROM v_tutor::text THEN
      RAISE EXCEPTION 'VALIDACION: el archivo no fue cargado por este tutor'
        USING ERRCODE = 'AW400';
    END IF;

    v_mime := v_meta ->> 'mimetype';
    v_size := nullif(v_meta ->> 'size', '')::bigint;
    IF v_mime IS NULL OR v_mime NOT IN (
         'application/pdf',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document') THEN
      RAISE EXCEPTION 'VALIDACION: el archivo debe ser PDF o DOCX' USING ERRCODE = 'AW400';
    END IF;
    IF v_size IS NULL OR v_size <= 0 OR v_size > 10485760 THEN
      RAISE EXCEPTION 'VALIDACION: el archivo está vacío o supera 10 MiB' USING ERRCODE = 'AW400';
    END IF;

    -- Reintento con el mismo archivo: se reutiliza su registro
    SELECT a.id, a.alumno_periodo_id INTO v_archivo_id, v_arch_ap
      FROM public.archivo_ficha a
     WHERE a.object_key = p_object_key;

    IF FOUND THEN
      IF v_arch_ap <> p_alumno_periodo_id THEN
        RAISE EXCEPTION 'VALIDACION: el archivo pertenece a otra inscripción' USING ERRCODE = 'AW400';
      END IF;
    ELSE
      INSERT INTO public.archivo_ficha
             (alumno_periodo_id, object_key, nombre_original, mime_type, tamano_bytes, creado_por)
      VALUES (p_alumno_periodo_id, p_object_key,
              coalesce(nullif(btrim(p_nombre_original), ''), split_part(p_object_key, '/', 2)),
              v_mime, v_size, v_tutor)
      RETURNING id INTO v_archivo_id;
    END IF;
  END IF;

  -- 4. Datos del alumno con control de versión (la matrícula no se toca)
  SELECT ap.alumno_id INTO v_alumno_id
    FROM public.alumno_periodo ap
   WHERE ap.id = p_alumno_periodo_id;

  UPDATE public.alumno a
     SET nombre_completo = btrim(p_nombre_completo),
         correo          = nullif(btrim(p_correo), ''),
         telefono        = nullif(btrim(p_telefono), ''),
         matricula       = coalesce(nullif(v_matricula, ''), a.matricula),  -- NUEVO
         curp            = v_curp,
         domicilio       = nullif(btrim(p_domicilio), ''),
         fecha_nacimiento = p_fecha_nacimiento,
         version         = a.version + 1,
         actualizado_en  = now()
   WHERE a.id = v_alumno_id
     AND a.version = p_version_alumno
  RETURNING a.version INTO v_ver_alumno;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CONFLICTO: el alumno fue modificado por otra persona; recarga y vuelve a aplicar tus cambios'
      USING ERRCODE = 'AW409';
  END IF;

  -- 4b. NUEVO · Cambiar el grupo de la inscripción (mismo periodo; la FK
  --     compuesta garantiza que grupo y periodo correspondan)
  IF p_grupo_periodo_id IS NOT NULL AND p_grupo_periodo_id <> v_grupo_act THEN
    UPDATE public.alumno_periodo ap
       SET grupo_periodo_id = p_grupo_periodo_id
     WHERE ap.id = p_alumno_periodo_id;
  END IF;

  -- 5. Ficha: alta o actualización con control de versión
  IF p_version_ficha IS NULL THEN
    BEGIN
      INSERT INTO public.ficha_identificacion
             (alumno_periodo_id, promedio_anterior, archivo_id, actualizada_por)
      VALUES (p_alumno_periodo_id, p_promedio_anterior, v_archivo_id, v_tutor)
      RETURNING id, version INTO v_ficha_id, v_ver_ficha;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'CONFLICTO: la ficha ya existe; recarga para editar la versión actual'
        USING ERRCODE = 'AW409';
    END;
  ELSE
    UPDATE public.ficha_identificacion f
       SET promedio_anterior = p_promedio_anterior,
           archivo_id        = coalesce(v_archivo_id, f.archivo_id),  -- sin archivo nuevo, conserva el actual
           actualizada_por   = v_tutor,
           actualizada_en    = now(),
           version           = f.version + 1
     WHERE f.alumno_periodo_id = p_alumno_periodo_id
       AND f.version = p_version_ficha
    RETURNING f.id, f.version, f.archivo_id INTO v_ficha_id, v_ver_ficha, v_archivo_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'CONFLICTO: la ficha fue modificada por otra persona; recarga y vuelve a aplicar tus cambios'
        USING ERRCODE = 'AW409';
    END IF;
  END IF;

  RETURN QUERY SELECT v_ficha_id, v_ver_ficha, v_ver_alumno, v_archivo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.guardar_ficha(uuid, text, text, text, text, text, date, numeric, integer, integer, text, text, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_ficha(uuid, text, text, text, text, text, date, numeric, integer, integer, text, text, text, uuid)
  TO authenticated;


-- ---------------------------------------------------------------------
-- registrar_alumno_ficha (08): alta de alumno desde la ficha (HU-02)
-- ---------------------------------------------------------------------
-- Qué hace registrar_alumno_ficha (todo en una transacción):
--   1. Exige tutor habilitado con asignación en el grupo elegido, y que el
--      grupo sea del periodo actual (privado.periodo_actual(), definida en 07).
--   2. Valida y normaliza matrícula, nombre, CURP y fecha de nacimiento
--      con las mismas reglas de guardar_ficha.
--   3. Si la matrícula no existe, crea el alumno.
--      Si ya existe (por ejemplo, se reinscribe en un periodo nuevo),
--      reutiliza ese alumno solo si el nombre coincide; si no coincide,
--      rechaza para no sobrescribir los datos de otra persona por una
--      matrícula mal escrita. Al reutilizarlo actualiza sus datos con los
--      de la ficha nueva (lo mismo que haría guardar_ficha).
--   4. Crea la inscripción (alumno_periodo) en el grupo y su periodo.
--      Si el alumno ya tiene inscripción en ese periodo, rechaza.
--   5. Crea la ficha (sin archivo). El documento se adjunta después con
--      guardar_ficha, que es la única vía que valida archivos: la app sube
--      el archivo a fichas/{alumno_periodo_id}/{uuid}.pdf|docx y llama a
--      guardar_ficha con las versiones que devuelve esta función.
--
-- Errores (mismos SQLSTATE que guardar_ficha):
--   AW400 validación (incluye grupo fuera del periodo actual) · AW404 grupo fuera del ámbito · AW409 conflicto
--   (matrícula de otra persona o alumno ya inscrito en ese periodo).

CREATE OR REPLACE FUNCTION public.registrar_alumno_ficha(
  p_grupo_periodo_id   uuid,
  p_matricula          text,
  p_nombre_completo    text,
  p_correo             text,
  p_telefono           text,
  p_curp               text,
  p_domicilio          text,
  p_fecha_nacimiento   date,
  p_promedio_anterior  numeric
)
RETURNS TABLE (alumno_periodo_id uuid, alumno_id uuid, ficha_id uuid,
               version_ficha integer, version_alumno integer, alumno_existente boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_tutor       uuid := auth.uid();
  v_matricula   text := upper(btrim(p_matricula));
  v_curp        text := nullif(upper(btrim(p_curp)), '');
  v_periodo     uuid;
  v_alumno_id   uuid;
  v_nombre_act  text;
  v_existente   boolean := false;
  v_ver_alumno  integer;
  v_ap_id       uuid;
  v_ficha_id    uuid;
  v_ver_ficha   integer;
BEGIN
  -- 1. Permiso sobre el grupo (también exige tutor habilitado)
  IF v_tutor IS NULL OR p_grupo_periodo_id IS NULL OR NOT privado.puede_ver_grupo(p_grupo_periodo_id) THEN
    RAISE EXCEPTION 'NO_ENCONTRADO: grupo inexistente o no asignado a este tutor'
      USING ERRCODE = 'AW404';
  END IF;
  SELECT g.periodo_id INTO v_periodo FROM public.grupo_periodo g WHERE g.id = p_grupo_periodo_id;
  IF v_periodo IS DISTINCT FROM privado.periodo_actual() THEN
    RAISE EXCEPTION 'VALIDACION: solo se pueden registrar alumnos en grupos del periodo actual' USING ERRCODE = 'AW400';
  END IF;

  -- 2. Validaciones (mismas reglas que guardar_ficha)
  IF v_matricula IS NULL OR v_matricula = '' THEN
    RAISE EXCEPTION 'VALIDACION: la matrícula es obligatoria' USING ERRCODE = 'AW400';
  END IF;
  IF p_nombre_completo IS NULL OR btrim(p_nombre_completo) = '' THEN
    RAISE EXCEPTION 'VALIDACION: nombre_completo es obligatorio' USING ERRCODE = 'AW400';
  END IF;
  IF v_curp IS NOT NULL AND v_curp !~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[A-Z0-9][0-9]$' THEN
    RAISE EXCEPTION 'VALIDACION: la CURP no tiene un formato válido' USING ERRCODE = 'AW400';
  END IF;
  IF p_fecha_nacimiento IS NOT NULL
     AND (p_fecha_nacimiento > current_date OR p_fecha_nacimiento < DATE '1900-01-01') THEN
    RAISE EXCEPTION 'VALIDACION: la fecha de nacimiento no es válida' USING ERRCODE = 'AW400';
  END IF;
  IF p_promedio_anterior IS NOT NULL AND p_promedio_anterior < 0 THEN
    RAISE EXCEPTION 'VALIDACION: el promedio no es válido' USING ERRCODE = 'AW400';
  END IF;

  -- 3. Alumno: nuevo o existente con la misma matrícula
  SELECT a.id, a.nombre_completo INTO v_alumno_id, v_nombre_act
    FROM public.alumno a
   WHERE a.matricula = v_matricula
   FOR UPDATE;

  IF v_curp IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.alumno x
        WHERE x.curp = v_curp AND x.id IS DISTINCT FROM v_alumno_id) THEN
    RAISE EXCEPTION 'VALIDACION: esa CURP ya está registrada en otro alumno' USING ERRCODE = 'AW400';
  END IF;

  IF v_alumno_id IS NULL THEN
    INSERT INTO public.alumno (matricula, nombre_completo, correo, telefono, curp, domicilio, fecha_nacimiento)
    VALUES (v_matricula, btrim(p_nombre_completo), nullif(btrim(p_correo), ''), nullif(btrim(p_telefono), ''),
            v_curp, nullif(btrim(p_domicilio), ''), p_fecha_nacimiento)
    RETURNING id, version INTO v_alumno_id, v_ver_alumno;
  ELSE
    -- Nombre comparado sin mayúsculas, acentos ni espacios repetidos
    IF regexp_replace(translate(lower(btrim(v_nombre_act)), 'áéíóúüñàèìòù', 'aeiouunaeiou'), '\s+', ' ', 'g')
       <> regexp_replace(translate(lower(btrim(p_nombre_completo)), 'áéíóúüñàèìòù', 'aeiouunaeiou'), '\s+', ' ', 'g') THEN
      RAISE EXCEPTION 'CONFLICTO: la matrícula % ya pertenece a otro alumno; verifica la matrícula', v_matricula
        USING ERRCODE = 'AW409';
    END IF;
    v_existente := true;
    UPDATE public.alumno a
       SET nombre_completo  = btrim(p_nombre_completo),
           correo           = nullif(btrim(p_correo), ''),
           telefono         = nullif(btrim(p_telefono), ''),
           curp             = v_curp,
           domicilio        = nullif(btrim(p_domicilio), ''),
           fecha_nacimiento = p_fecha_nacimiento,
           version          = a.version + 1,
           actualizado_en   = now()
     WHERE a.id = v_alumno_id
    RETURNING a.version INTO v_ver_alumno;
  END IF;

  -- 4. Inscripción en el grupo y su periodo
  BEGIN
    INSERT INTO public.alumno_periodo (alumno_id, periodo_id, grupo_periodo_id)
    VALUES (v_alumno_id, v_periodo, p_grupo_periodo_id)
    RETURNING id INTO v_ap_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'CONFLICTO: el alumno ya tiene una inscripción en ese periodo; búscalo en tus grupos'
      USING ERRCODE = 'AW409';
  END;

  -- 5. Ficha sin archivo (el archivo se adjunta con guardar_ficha)
  INSERT INTO public.ficha_identificacion (alumno_periodo_id, promedio_anterior, archivo_id, actualizada_por)
  VALUES (v_ap_id, p_promedio_anterior, NULL, v_tutor)
  RETURNING id, version INTO v_ficha_id, v_ver_ficha;

  RETURN QUERY SELECT v_ap_id, v_alumno_id, v_ficha_id, v_ver_ficha, v_ver_alumno, v_existente;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_alumno_ficha(uuid, text, text, text, text, text, text, date, numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_alumno_ficha(uuid, text, text, text, text, text, text, date, numeric)
  TO authenticated;


-- =====================================================================
-- AWGST · 04_datos_prueba.sql
-- Datos FICTICIOS para desarrollo y pruebas. Nunca datos reales.
-- Se ejecuta como postgres (se salta el RLS a propósito).
--
-- Escenario:
--   Tutor A → grupo ISC 7A        Tutor B → grupo ISC 7B
--   Tutor C → deshabilitado (tiene asignación a 7A, pero no debe ver nada)
--
-- EN SUPABASE: primero crear los 3 usuarios en Authentication → Users y
-- reemplazar aquí los UUID 1111…, 2222… y 3333… por los que asigne Supabase.
-- =====================================================================

-- Tutores
INSERT INTO tutor (id, nombre, habilitado) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Tutor A (prueba)', true),
  ('22222222-2222-2222-2222-222222222222', 'Tutor B (prueba)', true),
  ('33333333-3333-3333-3333-333333333333', 'Tutor C deshabilitado (prueba)', false);

-- Periodo y grupos
INSERT INTO periodo_academico (id, clave, nombre, inicio, fin) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '2026-AGO-DIC', 'Agosto–Diciembre 2026', '2026-08-17', '2026-12-18');

INSERT INTO grupo_periodo (id, periodo_id, clave_grupo, carrera, semestre) VALUES
  ('bbbbbbbb-0000-0000-0000-00000000007a', 'aaaaaaaa-0000-0000-0000-000000000001', 'A', 'ISC', 7),
  ('bbbbbbbb-0000-0000-0000-00000000007b', 'aaaaaaaa-0000-0000-0000-000000000001', 'B', 'ISC', 7);

INSERT INTO asignacion_tutor (tutor_id, grupo_periodo_id, habilitada) VALUES
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000007a', true),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-00000000007b', true),
  ('33333333-3333-3333-3333-333333333333', 'bbbbbbbb-0000-0000-0000-00000000007a', true);

-- Alumnos (matrículas con ceros iniciales a propósito)
-- CURP y domicilios FICTICIOS (solo cumplen el formato)
INSERT INTO alumno (id, matricula, nombre_completo, correo, telefono, curp, domicilio, fecha_nacimiento) VALUES
  ('cccccccc-0000-0000-0000-000000000001', '00230001', 'Alumno Uno Prueba',    'uno@alumnos.test',    '4920000001',
   'UNPA030115HZSNRA01', 'Calle Ficticia 1, Col. Centro', '2003-01-15'),
  ('cccccccc-0000-0000-0000-000000000002', '00230002', 'Alumna Dos Prueba',    'dos@alumnos.test',    '4920000002',
   'DOPA040322MZSRRA02', 'Calle Ficticia 2, Col. Centro', '2004-03-22'),
  ('cccccccc-0000-0000-0000-000000000003', '00230003', 'Alumno Tres Prueba',   'tres@alumnos.test',   '4920000003',
   'TRPA030707HZSRRB03', 'Calle Ficticia 3, Col. Centro', '2003-07-07'),
  ('cccccccc-0000-0000-0000-000000000004', '00230004', 'Alumna Cuatro Prueba', 'cuatro@alumnos.test', '4920000004',
   'CUPA041130MZSRRC04', 'Calle Ficticia 4, Col. Centro', '2004-11-30');

-- Inscripciones: 1 y 2 en 7A (tutor A); 3 y 4 en 7B (tutor B)
INSERT INTO alumno_periodo (id, alumno_id, periodo_id, grupo_periodo_id) VALUES
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000007a'),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000007a'),
  ('dddddddd-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000007b'),
  ('dddddddd-0000-0000-0000-000000000004', 'cccccccc-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000007b');

-- Catálogo de servicios de canalización (las 4 opciones de la HU-06)
INSERT INTO servicio_canalizacion (codigo, nombre) VALUES
  ('becas',                 'Becas'),
  ('asesorias',             'Asesorías'),
  ('atencion_medica',       'Atención Médica'),
  ('atencion_psicologica',  'Atención Psicológica');

-- Algunos registros de ejemplo
INSERT INTO atencion (alumno_periodo_id, tutor_id, operacion_id, ocurrida_en, motivo, notas_acuerdos) VALUES
  ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', gen_random_uuid(),
   '2026-09-10 10:30-06', 'academico', 'Acuerda asistir a asesorías de Cálculo.'),
  ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', gen_random_uuid(),
   '2026-10-02 12:00-06', 'familiar', 'Seguimiento de situación familiar.'),
  ('dddddddd-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', gen_random_uuid(),
   '2026-09-15 09:00-06', 'economico', 'Se le informa sobre becas.');

INSERT INTO seguimiento (alumno_periodo_id, tutor_id, operacion_id, fecha, avance, comentarios) VALUES
  ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', gen_random_uuid(),
   '2026-10-20', 'Mejoró asistencia', 'Va al corriente en Cálculo.');

INSERT INTO canalizacion (alumno_periodo_id, tutor_id, operacion_id, servicio_codigo, fecha, motivo) VALUES
  ('dddddddd-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', gen_random_uuid(),
   'becas', '2026-09-16', 'Apoyo para trámite de beca.');

COMMIT;  -- guarda la estructura y los datos antes de las pruebas


-- =====================================================================
-- AWGST · 05_pruebas_rls.sql
-- Pruebas automáticas de permisos (sección 9 del diseño técnico).
-- Ejecutar DESPUÉS de 00 a 04 (en local; usa la simulación de Storage del 00). Cada bloque se deshace con ROLLBACK, así
-- que no deja basura. En pgAdmin, revisa la pestaña "Messages":
-- cada prueba imprime "OK ..." y si algo falla se detiene con un error.
--
-- Importante: el usuario postgres se SALTA el RLS. Por eso cada prueba
-- cambia al rol "authenticated" y simula la sesión del tutor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Prueba 1 · Tutor A solo ve su grupo (7A)
-- ---------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM alumno) = 2,            'Tutor A debería ver 2 alumnos';
  ASSERT (SELECT count(*) FROM alumno_periodo) = 2,    'Tutor A debería ver 2 inscripciones';
  ASSERT (SELECT count(*) FROM grupo_periodo) = 1,     'Tutor A debería ver 1 grupo';
  ASSERT (SELECT count(*) FROM actividad_tutoria) = 3, 'Tutor A debería ver 3 actividades';
  ASSERT NOT EXISTS (SELECT 1 FROM alumno WHERE matricula = '00230003'),
         'Tutor A NO debería ver alumnos del grupo 7B';
  ASSERT (SELECT count(*) FROM canalizacion) = 0,      'Tutor A no debería ver la canalización de 7B';
  RAISE NOTICE 'OK 1 · Tutor A solo ve su grupo';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 2 · Tutor A no puede registrar sobre un alumno ajeno ni
--            hacerse pasar por otro tutor
-- ---------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  -- Alumno de 7B por ID directo
  BEGIN
    INSERT INTO atencion (alumno_periodo_id, operacion_id, ocurrida_en, motivo, notas_acuerdos)
    VALUES ('dddddddd-0000-0000-0000-000000000003', gen_random_uuid(), now(), 'academico', 'x');
    RAISE EXCEPTION 'FALLO: Tutor A registró una atención de un alumno ajeno';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Alumno propio, pero firmando como tutor B
  BEGIN
    INSERT INTO atencion (alumno_periodo_id, tutor_id, operacion_id, ocurrida_en, motivo, notas_acuerdos)
    VALUES ('dddddddd-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
            gen_random_uuid(), now(), 'academico', 'x');
    RAISE EXCEPTION 'FALLO: Tutor A registró una atención a nombre de otro tutor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Alta válida: alumno propio, tutor tomado de la sesión
  INSERT INTO atencion (alumno_periodo_id, operacion_id, ocurrida_en, motivo, notas_acuerdos)
  VALUES ('dddddddd-0000-0000-0000-000000000001', gen_random_uuid(), now(), 'psicologico', 'Alta válida');
  ASSERT (SELECT count(*) FROM atencion) = 3, 'Tutor A debería ver 3 atenciones tras el alta';

  -- La matrícula no se puede modificar desde la app
  BEGIN
    UPDATE alumno SET matricula = '99999999' WHERE id = 'cccccccc-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'FALLO: Tutor A pudo cambiar una matrícula';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  RAISE NOTICE 'OK 2 · Altas ajenas rechazadas, alta propia aceptada, matrícula protegida';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 3 · Reintento con el mismo operacion_id no duplica
-- ---------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE v_op uuid := gen_random_uuid();
BEGIN
  INSERT INTO seguimiento (alumno_periodo_id, operacion_id, fecha, avance)
  VALUES ('dddddddd-0000-0000-0000-000000000002', v_op, current_date, 'Primer envío');
  BEGIN
    INSERT INTO seguimiento (alumno_periodo_id, operacion_id, fecha, avance)
    VALUES ('dddddddd-0000-0000-0000-000000000002', v_op, current_date, 'Reintento');
    RAISE EXCEPTION 'FALLO: se duplicó un registro con el mismo operacion_id';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  RAISE NOTICE 'OK 3 · operacion_id evita duplicados';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 4 · Tutor B ve solo 7B
-- ---------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM alumno) = 2,            'Tutor B debería ver 2 alumnos';
  ASSERT (SELECT count(*) FROM actividad_tutoria) = 2, 'Tutor B debería ver 2 actividades';
  ASSERT NOT EXISTS (SELECT 1 FROM alumno WHERE matricula = '00230001'),
         'Tutor B NO debería ver alumnos del grupo 7A';
  RAISE NOTICE 'OK 4 · Tutor B solo ve su grupo';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 5 · Tutor deshabilitado y usuario sin sesión no ven nada
-- ---------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM alumno) = 0,            'Tutor C (deshabilitado) no debería ver alumnos';
  ASSERT (SELECT count(*) FROM periodo_academico) = 0, 'Tutor C no debería ver periodos';
  ASSERT (SELECT count(*) FROM actividad_tutoria) = 0, 'Tutor C no debería ver actividades';
  RAISE NOTICE 'OK 5a · Tutor deshabilitado sin acceso';
END $$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM alumno) = 0, 'Sin sesión no se debería ver ningún alumno';
  RAISE NOTICE 'OK 5b · Sin sesión, sin acceso';
END $$;
ROLLBACK;


-- ---------------------------------------------------------------------
-- Prueba 6 · guardar_ficha: alta, conflicto, ámbito y validación del
--            adjunto en Storage (existe, carpeta, autor, tipo y tamaño)
-- ---------------------------------------------------------------------
BEGIN;
-- Como postgres: se simulan archivos ya subidos al bucket "fichas"
INSERT INTO storage.objects (bucket_id, name, owner_id, metadata) VALUES
  ('fichas', 'dddddddd-0000-0000-0000-000000000001/ficha-valida.pdf',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"application/pdf","size":120000}'),
  ('fichas', 'dddddddd-0000-0000-0000-000000000002/otra-inscripcion.pdf',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"application/pdf","size":120000}'),
  ('fichas', 'dddddddd-0000-0000-0000-000000000001/subida-por-b.pdf',
   '22222222-2222-2222-2222-222222222222', '{"mimetype":"application/pdf","size":120000}'),
  ('fichas', 'dddddddd-0000-0000-0000-000000000001/muy-grande.pdf',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"application/pdf","size":20971520}'),
  ('fichas', 'dddddddd-0000-0000-0000-000000000001/imagen.png',
   '11111111-1111-1111-1111-111111111111', '{"mimetype":"image/png","size":5000}');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r record; v_arch uuid; ap1 uuid := 'dddddddd-0000-0000-0000-000000000001';
BEGIN
  -- Alta de ficha sin archivo (alumno en versión 1, ficha nueva)
  SELECT * INTO r FROM guardar_ficha(ap1, 'Alumno Uno Prueba', 'uno@alumnos.test', '4920000001', NULL, NULL, NULL, 8.75, 1, NULL);
  ASSERT r.version_ficha = 1 AND r.version_alumno = 2 AND r.archivo_id IS NULL,
         'Alta de ficha con valores incorrectos';

  -- Edición con versión vieja → CONFLICTO
  BEGIN
    PERFORM guardar_ficha(ap1, 'Otro nombre', NULL, NULL, NULL, NULL, NULL, 9, 1, 1);
    RAISE EXCEPTION 'FALLO: se aceptó un guardado con versión vieja';
  EXCEPTION WHEN SQLSTATE 'AW409' THEN NULL;
  END;

  -- Edición correcta con archivo válido (existe, su carpeta, subido por A)
  SELECT * INTO r FROM guardar_ficha(ap1, 'Alumno Uno Prueba', 'uno@alumnos.test', '4920000001', NULL, NULL, NULL, 9.10, 2, 1,
                                     'dddddddd-0000-0000-0000-000000000001/ficha-valida.pdf', 'Ficha Uno.pdf');
  ASSERT r.version_ficha = 2 AND r.archivo_id IS NOT NULL, 'Debió ligar el archivo válido';
  v_arch := r.archivo_id;
  ASSERT (SELECT nombre_original FROM archivo_ficha WHERE id = v_arch) = 'Ficha Uno.pdf',
         'Debió registrar el archivo con su nombre original';

  -- Archivo que no existe en Storage → VALIDACION
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, 9.10, 3, 2,
                          'dddddddd-0000-0000-0000-000000000001/no-existe.pdf');
    RAISE EXCEPTION 'FALLO: se ligó un archivo inexistente';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;

  -- Archivo en la carpeta de otra inscripción → VALIDACION
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, 9.10, 3, 2,
                          'dddddddd-0000-0000-0000-000000000002/otra-inscripcion.pdf');
    RAISE EXCEPTION 'FALLO: se ligó un archivo de otra inscripción';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;

  -- Archivo subido por otro tutor → VALIDACION
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, 9.10, 3, 2,
                          'dddddddd-0000-0000-0000-000000000001/subida-por-b.pdf');
    RAISE EXCEPTION 'FALLO: se ligó un archivo cargado por otro tutor';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;

  -- Archivo de más de 10 MiB y archivo que no es PDF/DOCX → VALIDACION
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, 9.10, 3, 2,
                          'dddddddd-0000-0000-0000-000000000001/muy-grande.pdf');
    RAISE EXCEPTION 'FALLO: se aceptó un archivo de más de 10 MiB';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, 9.10, 3, 2,
                          'dddddddd-0000-0000-0000-000000000001/imagen.png');
    RAISE EXCEPTION 'FALLO: se aceptó un archivo que no es PDF ni DOCX';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;

  -- Tras los rechazos, la ficha y su adjunto siguen como estaban
  ASSERT (SELECT version FROM ficha_identificacion WHERE alumno_periodo_id = ap1) = 2,
         'La ficha debió conservar su versión anterior';
  ASSERT (SELECT archivo_id FROM ficha_identificacion WHERE alumno_periodo_id = ap1) = v_arch,
         'La ficha debió conservar su adjunto anterior';
  ASSERT (SELECT count(*) FROM archivo_ficha) = 1, 'No debió registrarse ningún archivo rechazado';

  -- Edición solo de datos: conserva el adjunto actual
  SELECT * INTO r FROM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, 9.50, 3, 2);
  ASSERT r.version_ficha = 3 AND r.archivo_id = v_arch, 'Editar sin archivo debió conservar el adjunto';

  -- CURP, domicilio y fecha de nacimiento (alumno en versión 4, ficha en 3)
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, 'ABC123', NULL, NULL, 9.50, 4, 3);
    RAISE EXCEPTION 'FALLO: se aceptó una CURP con formato inválido';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, 'DOPA040322MZSRRA02', NULL, NULL, 9.50, 4, 3);
    RAISE EXCEPTION 'FALLO: se aceptó la CURP de otro alumno';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, DATE '2999-01-01', 9.50, 4, 3);
    RAISE EXCEPTION 'FALLO: se aceptó una fecha de nacimiento futura';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  SELECT * INTO r FROM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, ' unpa030115hzsnra01 ',
                                     'Calle Ficticia 10, Col. Centro', DATE '2003-01-15', 9.50, 4, 3);
  ASSERT (SELECT curp FROM alumno WHERE id = 'cccccccc-0000-0000-0000-000000000001') = 'UNPA030115HZSNRA01',
         'La CURP debió guardarse en mayúsculas y sin espacios';
  ASSERT (SELECT domicilio FROM alumno WHERE id = 'cccccccc-0000-0000-0000-000000000001') = 'Calle Ficticia 10, Col. Centro',
         'Debió guardarse el domicilio nuevo';

  -- Alumno de otro grupo → NO_ENCONTRADO
  BEGIN
    PERFORM guardar_ficha('dddddddd-0000-0000-0000-000000000003', 'X', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL);
    RAISE EXCEPTION 'FALLO: guardó la ficha de un alumno ajeno';
  EXCEPTION WHEN SQLSTATE 'AW404' THEN NULL;
  END;

  RAISE NOTICE 'OK 6 · guardar_ficha: alta, conflicto, ámbito, adjunto en Storage y CURP';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 7 · Sin escritura directa: alumno, ficha y archivo solo cambian
--            mediante guardar_ficha
-- ---------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  BEGIN
    UPDATE alumno SET nombre_completo = 'Editado directo' WHERE id = 'cccccccc-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'FALLO: se editó un alumno sin pasar por guardar_ficha';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO ficha_identificacion (alumno_periodo_id) VALUES ('dddddddd-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'FALLO: se creó una ficha sin pasar por guardar_ficha';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE ficha_identificacion SET promedio_anterior = 10;
    RAISE EXCEPTION 'FALLO: se editó una ficha sin pasar por guardar_ficha';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO archivo_ficha (alumno_periodo_id, object_key, nombre_original, mime_type, tamano_bytes)
    VALUES ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001/x.pdf',
            'x.pdf', 'application/pdf', 100);
    RAISE EXCEPTION 'FALLO: se registró un archivo sin pasar por guardar_ficha';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  RAISE NOTICE 'OK 7 · Alumno, ficha y archivo no aceptan escritura directa';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 8 · Tutor con dos grupos: ve ambos; al deshabilitar una
--            asignación conserva acceso solo al otro grupo
-- ---------------------------------------------------------------------
BEGIN;
-- Como postgres: el tutor A recibe también el grupo 7B
INSERT INTO asignacion_tutor (tutor_id, grupo_periodo_id, habilitada)
VALUES ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000007b', true);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM grupo_periodo) = 2,     'Con dos asignaciones debería ver 2 grupos';
  ASSERT (SELECT count(*) FROM alumno) = 4,            'Con dos asignaciones debería ver 4 alumnos';
  ASSERT (SELECT count(*) FROM actividad_tutoria) = 5, 'Con dos asignaciones debería ver 5 actividades';
END $$;

-- Como postgres: se deshabilita la asignación de 7A
RESET ROLE;
UPDATE asignacion_tutor SET habilitada = false
 WHERE tutor_id = '11111111-1111-1111-1111-111111111111'
   AND grupo_periodo_id = 'bbbbbbbb-0000-0000-0000-00000000007a';

SET LOCAL ROLE authenticated;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM grupo_periodo) = 1, 'Debería ver solo el grupo que sigue habilitado';
  ASSERT (SELECT count(*) FROM alumno) = 2,        'Debería ver solo los 2 alumnos de 7B';
  ASSERT NOT EXISTS (SELECT 1 FROM alumno WHERE matricula IN ('00230001', '00230002')),
         'No debería ver alumnos del grupo deshabilitado';
  BEGIN
    INSERT INTO atencion (alumno_periodo_id, operacion_id, ocurrida_en, motivo, notas_acuerdos)
    VALUES ('dddddddd-0000-0000-0000-000000000001', gen_random_uuid(), now(), 'academico', 'x');
    RAISE EXCEPTION 'FALLO: registró en un grupo con asignación deshabilitada';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'OK 8 · Dos grupos visibles; al deshabilitar uno queda solo el otro';
END $$;
ROLLBACK;

-- ---------------------------------------------------------------------
-- Prueba 9 · Restricciones de datos
-- ---------------------------------------------------------------------
BEGIN;
DO $$
BEGIN
  -- Grupo de otro periodo en la inscripción
  INSERT INTO periodo_academico (id, clave, nombre, inicio, fin)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000002', '2027-ENE-JUN', 'Ene–Jun 2027', '2027-01-25', '2027-06-11');
  BEGIN
    INSERT INTO alumno_periodo (alumno_id, periodo_id, grupo_periodo_id)
    VALUES ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002',
            'bbbbbbbb-0000-0000-0000-00000000007a');
    RAISE EXCEPTION 'FALLO: se aceptó un grupo de otro periodo';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  -- Matrícula sin normalizar
  BEGIN
    INSERT INTO alumno (matricula, nombre_completo) VALUES (' 00230009 ', 'X');
    RAISE EXCEPTION 'FALLO: se aceptó una matrícula con espacios';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Motivo fuera del catálogo
  BEGIN
    INSERT INTO atencion (alumno_periodo_id, tutor_id, operacion_id, ocurrida_en, motivo, notas_acuerdos)
    VALUES ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
            gen_random_uuid(), now(), 'deportivo', 'x');
    RAISE EXCEPTION 'FALLO: se aceptó un motivo inválido';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Periodo con fechas invertidas
  BEGIN
    INSERT INTO periodo_academico (clave, nombre, inicio, fin) VALUES ('MAL', 'Mal', '2027-02-01', '2027-01-01');
    RAISE EXCEPTION 'FALLO: se aceptó un periodo con inicio > fin';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- CURP con formato inválido directo en la tabla
  BEGIN
    INSERT INTO alumno (matricula, nombre_completo, curp) VALUES ('00230010', 'X', 'NO-ES-CURP');
    RAISE EXCEPTION 'FALLO: la tabla aceptó una CURP inválida';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  RAISE NOTICE 'OK 9 · Restricciones de datos';
END $$;
ROLLBACK;


-- =====================================================================
-- 07 · Pruebas de corrección de matrícula y cambio de grupo
-- Cada bloque se deshace con ROLLBACK.
-- =====================================================================
BEGIN;
-- Como postgres: el tutor A recibe también el grupo 7B y existe un periodo 2027
INSERT INTO asignacion_tutor (tutor_id, grupo_periodo_id, habilitada)
VALUES ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000007b', true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r record; ap1 uuid := 'dddddddd-0000-0000-0000-000000000001';
BEGIN
  -- Matrícula duplicada → VALIDACION
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, NULL, '00230002');
    RAISE EXCEPTION 'FALLO: aceptó una matrícula de otro alumno';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  -- Matrícula vacía → VALIDACION
  BEGIN
    PERFORM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, NULL, '   ');
    RAISE EXCEPTION 'FALLO: aceptó una matrícula vacía';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  -- Cambio válido: matrícula normalizada y grupo 7B (asignado al tutor A)
  SELECT * INTO r FROM guardar_ficha(ap1, 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, NULL,
                                     ' 00230099 ', 'bbbbbbbb-0000-0000-0000-00000000007b');
  ASSERT (SELECT matricula FROM alumno WHERE id = 'cccccccc-0000-0000-0000-000000000001') = '00230099', 'Debió cambiar la matrícula';
  ASSERT (SELECT grupo_periodo_id FROM alumno_periodo WHERE id = ap1) = 'bbbbbbbb-0000-0000-0000-00000000007b', 'Debió mover el grupo';
  RAISE NOTICE 'OK P1 · Cambio de matrícula y de grupo asignado';
END $$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  -- Grupo no asignado al tutor → VALIDACION y nada cambia
  BEGIN
    PERFORM guardar_ficha('dddddddd-0000-0000-0000-000000000001', 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, NULL,
                          NULL, 'bbbbbbbb-0000-0000-0000-00000000007b');
    RAISE EXCEPTION 'FALLO: movió al alumno a un grupo no asignado';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  ASSERT (SELECT version FROM alumno WHERE id = 'cccccccc-0000-0000-0000-000000000001') = 1, 'No debió cambiar el alumno';
  RAISE NOTICE 'OK P2 · Grupo no asignado rechazado sin cambios';
END $$;
ROLLBACK;

-- P3 · Revisión 2: no se mueve a un grupo de otro periodo, ni se cambia de
--      grupo en un periodo que no es el actual
BEGIN;
-- Como postgres: periodo futuro 2027 con grupo asignado al tutor A, y un
-- periodo pasado 2026-ENE-JUN con dos grupos asignados y una inscripción
INSERT INTO periodo_academico (id, clave, nombre, inicio, fin) VALUES
  ('aaaaaaaa-0000-0000-0000-000000002027', '2027-ENE-JUN', 'Enero–Junio 2027', '2027-01-18', '2027-06-25'),
  ('aaaaaaaa-0000-0000-0000-000000002026', '2026-ENE-JUN', 'Enero–Junio 2026', '2026-01-19', '2026-06-26');
INSERT INTO grupo_periodo (id, periodo_id, clave_grupo, carrera, semestre) VALUES
  ('bbbbbbbb-0000-0000-0000-0000000027a1', 'aaaaaaaa-0000-0000-0000-000000002027', 'A', 'ISC', 8),
  ('bbbbbbbb-0000-0000-0000-0000000026a1', 'aaaaaaaa-0000-0000-0000-000000002026', 'A', 'ISC', 6),
  ('bbbbbbbb-0000-0000-0000-0000000026b1', 'aaaaaaaa-0000-0000-0000-000000002026', 'B', 'ISC', 6);
INSERT INTO asignacion_tutor (tutor_id, grupo_periodo_id, habilitada) VALUES
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-0000000027a1', true),
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-0000000026a1', true),
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-0000000026b1', true);
INSERT INTO alumno_periodo (id, alumno_id, periodo_id, grupo_periodo_id) VALUES
  ('dddddddd-0000-0000-0000-000000002601', 'cccccccc-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000002026', 'bbbbbbbb-0000-0000-0000-0000000026a1');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  BEGIN
    PERFORM guardar_ficha('dddddddd-0000-0000-0000-000000000001', 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, NULL,
                          NULL, 'bbbbbbbb-0000-0000-0000-0000000027a1');
    RAISE EXCEPTION 'FALLO: movió la inscripción a otro periodo';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  BEGIN
    PERFORM guardar_ficha('dddddddd-0000-0000-0000-000000002601', 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, NULL,
                          NULL, 'bbbbbbbb-0000-0000-0000-0000000026b1');
    RAISE EXCEPTION 'FALLO: cambió de grupo en un periodo que no es el actual';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  ASSERT (SELECT grupo_periodo_id FROM alumno_periodo WHERE id = 'dddddddd-0000-0000-0000-000000000001')
         = 'bbbbbbbb-0000-0000-0000-00000000007a', 'No debió mover la inscripción';
  ASSERT (SELECT version FROM alumno WHERE id = 'cccccccc-0000-0000-0000-000000000001') = 1, 'No debió cambiar el alumno';
  RAISE NOTICE 'OK P3 · Cambio a otro periodo y fuera del periodo actual rechazados';
END $$;
ROLLBACK;


-- =====================================================================
-- 08 · Pruebas de alta de alumnos desde la ficha. Cada bloque se deshace con ROLLBACK.
-- Tutor A: grupo 7A asignado. Tutor B: grupo 7B. Tutor C: deshabilitado.
-- =====================================================================

-- R1 · Alta de un alumno nuevo con su inscripción y ficha
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', ' 00239001 ', 'Alumna Nueva Prueba',
                                              'nueva@alumnos.test', '4920009001', 'nupa050101mzsrra09', 'Calle 9', '2005-01-01', 9.1);
  ASSERT NOT r.alumno_existente, 'Debió crear un alumno nuevo';
  ASSERT (SELECT matricula FROM alumno WHERE id = r.alumno_id) = '00239001', 'Matrícula normalizada';
  ASSERT (SELECT curp FROM alumno WHERE id = r.alumno_id) = 'NUPA050101MZSRRA09', 'CURP en mayúsculas';
  ASSERT (SELECT grupo_periodo_id FROM alumno_periodo WHERE id = r.alumno_periodo_id) = 'bbbbbbbb-0000-0000-0000-00000000007a', 'Inscripción en 7A';
  ASSERT (SELECT promedio_anterior FROM ficha_identificacion WHERE id = r.ficha_id) = 9.1, 'Ficha creada';
  -- El tutor A ya ve al alumno por RLS
  ASSERT (SELECT count(*) FROM alumno_periodo WHERE id = r.alumno_periodo_id) = 1, 'El tutor debe ver la inscripción';
  -- guardar_ficha puede continuar con las versiones devueltas
  PERFORM guardar_ficha(r.alumno_periodo_id, 'Alumna Nueva Prueba', 'nueva@alumnos.test', '4920009001', 'NUPA050101MZSRRA09',
                        'Calle 9', '2005-01-01', 9.5, r.version_alumno, r.version_ficha);
  RAISE NOTICE 'OK R1 · Alta de alumno, inscripción y ficha';
END $$;
ROLLBACK;

-- R2 · Grupo no asignado, tutor deshabilitado y validaciones
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007b', '00239002', 'Otro', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: registró en un grupo no asignado';
  EXCEPTION WHEN SQLSTATE 'AW404' THEN NULL;
  END;
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '  ', 'Sin matrícula', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: aceptó matrícula vacía';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00239003', 'CURP mala', NULL, NULL, 'ABC', NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: aceptó CURP inválida';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00239004', 'CURP repetida', NULL, NULL,
                                   'UNPA030115HZSNRA01', NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: aceptó la CURP de otro alumno';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  RAISE NOTICE 'OK R2 · Grupo ajeno y validaciones rechazados';
END $$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
DO $$
BEGIN
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00239005', 'Desde tutor C', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: un tutor deshabilitado registró un alumno';
  EXCEPTION WHEN SQLSTATE 'AW404' THEN NULL;
  END;
  RAISE NOTICE 'OK R3 · Tutor deshabilitado rechazado';
END $$;
ROLLBACK;

-- R4 · Matrícula existente: mismo periodo, nombre distinto y reinscripción
BEGIN;
-- Como postgres: el alumno 00230003 (Alumno Tres, de 7B) estuvo en un periodo
-- anterior; el tutor A no ve esa inscripción. Se le quita su inscripción de
-- 7B para simular que en el periodo actual todavía no está inscrito.
INSERT INTO periodo_academico (id, clave, nombre, inicio, fin)
VALUES ('aaaaaaaa-0000-0000-0000-000000002026', '2026-ENE-JUN', 'Enero–Junio 2026', '2026-01-19', '2026-06-26');
INSERT INTO grupo_periodo (id, periodo_id, clave_grupo, carrera, semestre)
VALUES ('bbbbbbbb-0000-0000-0000-0000000026a1', 'aaaaaaaa-0000-0000-0000-000000002026', 'A', 'ISC', 6);
UPDATE alumno_periodo SET periodo_id = 'aaaaaaaa-0000-0000-0000-000000002026', grupo_periodo_id = 'bbbbbbbb-0000-0000-0000-0000000026a1'
 WHERE alumno_id = 'cccccccc-0000-0000-0000-000000000003';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r record;
BEGIN
  -- Ya inscrito en el periodo actual (Alumno Uno en 7A)
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00230001', 'Alumno Uno Prueba', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: inscribió dos veces en el mismo periodo';
  EXCEPTION WHEN SQLSTATE 'AW409' THEN NULL;
  END;
  -- Matrícula de otra persona (nombre distinto): no sobrescribe
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00230003', 'Persona Distinta', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: usó la matrícula de otra persona';
  EXCEPTION WHEN SQLSTATE 'AW409' THEN NULL;
  END;
  -- Reinscripción en el periodo actual (nombre igual salvo acentos y mayúsculas)
  SELECT * INTO r FROM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00230003', 'ALUMNO  TRES  PRUÉBA',
                                              'tres@alumnos.test', NULL, NULL, NULL, NULL, NULL);
  ASSERT r.alumno_existente, 'Debió reutilizar al alumno';
  ASSERT r.alumno_id = 'cccccccc-0000-0000-0000-000000000003', 'Mismo alumno';
  RAISE NOTICE 'OK R4 · Matrícula existente: duplicado y nombre distinto rechazados, reinscripción aceptada';
END $$;
ROLLBACK;

-- R6 · Revisión 2: solo grupos del periodo actual
BEGIN;
INSERT INTO periodo_academico (id, clave, nombre, inicio, fin)
VALUES ('aaaaaaaa-0000-0000-0000-000000002027', '2027-ENE-JUN', 'Enero–Junio 2027', '2027-01-18', '2027-06-25');
INSERT INTO grupo_periodo (id, periodo_id, clave_grupo, carrera, semestre)
VALUES ('bbbbbbbb-0000-0000-0000-0000000027a1', 'aaaaaaaa-0000-0000-0000-000000002027', 'A', 'ISC', 8);
INSERT INTO asignacion_tutor (tutor_id, grupo_periodo_id, habilitada)
VALUES ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-0000000027a1', true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-0000000027a1', '00239007', 'Alumno Futuro', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: registró en un periodo que no es el actual';
  EXCEPTION WHEN SQLSTATE 'AW400' THEN NULL;
  END;
  RAISE NOTICE 'OK R6 · Grupo de otro periodo rechazado';
END $$;
ROLLBACK;

-- R5 · Sin sesión
BEGIN;
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM registrar_alumno_ficha('bbbbbbbb-0000-0000-0000-00000000007a', '00239006', 'Sin sesión', NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'FALLO: anon ejecutó la función';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'OK R5 · Sin sesión no puede ejecutar';
END $$;
ROLLBACK;
