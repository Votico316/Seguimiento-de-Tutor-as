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


