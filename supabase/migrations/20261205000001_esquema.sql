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


