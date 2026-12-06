-- =====================================================================
-- SOLO PARA EL SUPABASE LOCAL DE DESARROLLO (supabase start).
-- Crea en Supabase Auth las 3 cuentas de prueba del 04_datos_prueba.sql
-- con los mismos UUID, para poder iniciar sesión desde la app.
-- Contraseña de las tres cuentas: Prueba123!
-- En Supabase Cloud las cuentas se crean desde Authentication → Users.
-- =====================================================================

INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at, confirmation_token, email_change,
                        email_change_token_new, recovery_token)
SELECT '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('Prueba123!', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  FROM (VALUES
    ('11111111-1111-1111-1111-111111111111'::uuid, 'tutor.a@awgst.test'),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'tutor.b@awgst.test'),
    ('33333333-3333-3333-3333-333333333333'::uuid, 'tutor.c.deshabilitado@awgst.test')
  ) AS u(id, email)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider,
                             last_sign_in_at, created_at, updated_at)
SELECT gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
  FROM auth.users u
 WHERE u.id IN ('11111111-1111-1111-1111-111111111111',
                '22222222-2222-2222-2222-222222222222',
                '33333333-3333-3333-3333-333333333333')
ON CONFLICT DO NOTHING;
