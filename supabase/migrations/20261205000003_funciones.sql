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
-- =====================================================================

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
  p_nombre_original    text    DEFAULT NULL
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

REVOKE ALL ON FUNCTION public.guardar_ficha(uuid, text, text, text, text, text, date, numeric, integer, integer, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_ficha(uuid, text, text, text, text, text, date, numeric, integer, integer, text, text)
  TO authenticated;


