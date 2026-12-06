-- =====================================================================
-- PROVISIONAL Y SOLO PARA EL SUPABASE LOCAL DE DESARROLLO.
-- El archivo oficial es 06_storage_SOLO_SUPABASE.sql del responsable de
-- base de datos (no se recibió con la documentación). Este archivo solo
-- imita lo que describe la documentación para poder probar la app:
--   Bucket privado "fichas"; un tutor sube y lee únicamente en las
--   carpetas {alumno_periodo_id}/ de sus inscripciones.
-- Reemplazar por el 06 oficial en cuanto esté disponible.
-- =====================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('fichas', 'fichas', false, 10485760,
        ARRAY['application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY fichas_subir_propias ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fichas'
    AND CASE WHEN (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             THEN privado.puede_ver_inscripcion(((storage.foldername(name))[1])::uuid)
             ELSE false END
  );

CREATE POLICY fichas_leer_propias ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'fichas'
    AND CASE WHEN (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             THEN privado.puede_ver_inscripcion(((storage.foldername(name))[1])::uuid)
             ELSE false END
  );
