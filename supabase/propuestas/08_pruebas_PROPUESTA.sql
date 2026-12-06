-- =====================================================================
-- Pruebas de 08_registrar_alumno_ficha_PROPUESTA.sql (en local, después
-- de 04_datos_prueba y de 07). Cada bloque se deshace con ROLLBACK.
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
