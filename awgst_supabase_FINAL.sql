-- =====================================================================
-- AWGST · Base de datos para SUPABASE — versión FINAL (estructura vacía)
-- ---------------------------------------------------------------------
-- Este es el script que corresponde a la base que está en Supabase hoy.
-- Equivale a ejecutar, en orden:
--   1) awgst_supabase_vacia.sql
--   2) awgst_actualizacion_07_08.sql
-- Incluye: 13 tablas, vista actividad_tutoria, seguridad (RLS),
-- funciones guardar_ficha (14 parámetros), registrar_alumno_ficha y
-- privado.periodo_actual(), bucket privado "fichas" y el catálogo de
-- servicios de canalización (HU-06).
-- NO incluye tutores, grupos, alumnos ni registros de prueba.
-- Se ejecuta UNA sola vez en un proyecto NUEVO (SQL Editor de Supabase).
-- =====================================================================

BEGIN;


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
-- AWGST · Funciones de escritura (propuestas 07 y 08 del equipo)
-- =====================================================================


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

  -- 4. Datos del alumno con control de versión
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
-- registrar_alumno_ficha (08)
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
--      matrícula mal escrita. Al reutilizarlo actualiza solo los datos que
--      vengan llenos; los vacíos conservan lo que ya tenía.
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
    -- Solo se actualizan los datos que vienen llenos; los vacíos conservan
    -- lo que ya tenía el alumno (una reinscripción no borra su información).
    UPDATE public.alumno a
       SET nombre_completo  = btrim(p_nombre_completo),
           correo           = coalesce(nullif(btrim(p_correo), ''), a.correo),
           telefono         = coalesce(nullif(btrim(p_telefono), ''), a.telefono),
           curp             = coalesce(v_curp, a.curp),
           domicilio        = coalesce(nullif(btrim(p_domicilio), ''), a.domicilio),
           fecha_nacimiento = coalesce(p_fecha_nacimiento, a.fecha_nacimiento),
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
-- Catálogo de servicios de canalización (las 4 opciones de la HU-06)
-- =====================================================================
INSERT INTO servicio_canalizacion (codigo, nombre) VALUES
  ('becas',                 'Becas'),
  ('asesorias',             'Asesorías'),
  ('atencion_medica',       'Atención Médica'),
  ('atencion_psicologica',  'Atención Psicológica');


-- =====================================================================
-- AWGST · 06_storage_SOLO_SUPABASE.sql
-- ---------------------------------------------------------------------
-- SOLO PARA SUPABASE. NO EJECUTAR EN EL POSTGRESQL LOCAL (no existe el
-- esquema storage). No se pudo probar en local: verificar en Supabase.
--
-- Bucket privado "fichas". Cada archivo se guarda en una carpeta con el
-- id de la inscripción:  {alumno_periodo_id}/{uuid}.pdf  (o .docx)
-- El tutor solo puede subir/leer en carpetas de inscripciones que le
-- corresponden. Las descargas para el usuario pasan por el servidor.
-- =====================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('fichas', 'fichas', false, 10485760,
        ARRAY['application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY fichas_subir ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fichas'
    AND privado.puede_ver_inscripcion(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY fichas_leer ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'fichas'
    AND privado.puede_ver_inscripcion(((storage.foldername(name))[1])::uuid)
  );
-- Sin políticas de UPDATE ni DELETE: los archivos no se sobrescriben.
-- La limpieza de temporales sin referencia la hace una tarea operativa
-- con la clave administrativa (service_role), fuera de la app.

COMMIT;
