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
