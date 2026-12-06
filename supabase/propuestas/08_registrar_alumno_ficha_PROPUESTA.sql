-- =====================================================================
-- AWGST · 08_registrar_alumno_ficha · PROPUESTA PARA REVISIÓN
-- ---------------------------------------------------------------------
-- Escrito por el equipo de aplicación para que lo revise el responsable
-- de base de datos. Se aplica DESPUÉS de 07. No modifica tablas, RLS ni
-- guardar_ficha: solo agrega una función nueva.
--
-- Motivo: la ficha de identificación (HU-02) es la que registra al alumno.
-- La documentación decía que el padrón de alumnos lo cargaba el
-- administrador; eso fue un error del documento. Con esta función el
-- tutor registra desde la ficha a un alumno en uno de SUS grupos.
--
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
-- =====================================================================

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
