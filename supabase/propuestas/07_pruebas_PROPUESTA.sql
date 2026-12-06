-- =====================================================================
-- Pruebas de 07_guardar_ficha_cambio_grupo_PROPUESTA.sql (en local).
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
