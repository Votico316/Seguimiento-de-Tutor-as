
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
