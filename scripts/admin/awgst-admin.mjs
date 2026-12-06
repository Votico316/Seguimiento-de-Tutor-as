#!/usr/bin/env node
/**
 * AWGST · Script del administrador (fuera de la aplicación).
 *
 * Crea cuentas de tutor y les asigna grupos. Usa la clave secreta
 * (service_role) de Supabase, que NUNCA va en la aplicación ni en GitHub:
 * solo la tiene el administrador en su equipo, en scripts/admin/.env.admin.
 *
 * Uso:
 *   node --env-file=scripts/admin/.env.admin scripts/admin/awgst-admin.mjs <comando> [opciones]
 *
 * Comandos:
 *   crear-tutor        --correo C --nombre "Nombre" [--contrasena P]
 *   asignar-grupo      --correo C --periodo CLAVE --carrera ISC --semestre 7 --grupo A
 *                      [--nombre-periodo "Agosto–Diciembre 2026" --inicio AAAA-MM-DD --fin AAAA-MM-DD]
 *   quitar-grupo       --correo C --periodo CLAVE --carrera ISC --semestre 7 --grupo A
 *   deshabilitar-tutor --correo C
 *   habilitar-tutor    --correo C
 *   listar
 *
 * Los alumnos NO se cargan aquí: el tutor los registra desde la ficha de
 * identificación en la aplicación.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const clave = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

function salir(mensaje) {
  console.error(`✗ ${mensaje}`);
  if (/permission denied/i.test(mensaje)) {
    console.error(
      "  La clave secreta no tiene permisos sobre las tablas (el proyecto no expone tablas nuevas automáticamente).\n" +
        "  En el SQL Editor de Supabase ejecuta una vez:\n" +
        "  GRANT SELECT, INSERT, UPDATE ON tutor, periodo_academico, grupo_periodo, asignacion_tutor TO service_role;",
    );
  }
  process.exit(1);
}

if (!url || !clave) salir("Faltan SUPABASE_URL y SUPABASE_SECRET_KEY (ver scripts/admin/.env.admin.example).");
if (clave.startsWith("sb_publishable_")) salir("Esa es la clave pública. Este script necesita la clave secreta (service_role).");

const db = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });

const { positionals, values: o } = parseArgs({
  allowPositionals: true,
  options: {
    correo: { type: "string" },
    nombre: { type: "string" },
    contrasena: { type: "string" },
    periodo: { type: "string" },
    carrera: { type: "string" },
    semestre: { type: "string" },
    grupo: { type: "string" },
    "nombre-periodo": { type: "string" },
    inicio: { type: "string" },
    fin: { type: "string" },
  },
});

const requerir = (...nombres) => {
  for (const n of nombres) if (!o[n]?.trim()) salir(`Falta --${n}.`);
};

async function usuarioPorCorreo(correo) {
  const buscado = correo.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) salir(`No se pudo consultar Auth: ${error.message}`);
    const u = data.users.find((x) => x.email?.toLowerCase() === buscado);
    if (u) return u;
    if (data.users.length < 1000) return null;
  }
}

async function tutorPorCorreo(correo) {
  const u = await usuarioPorCorreo(correo);
  if (!u) salir(`No existe una cuenta con el correo ${correo}.`);
  const { data, error } = await db.from("tutor").select("id, nombre, habilitado").eq("id", u.id).maybeSingle();
  if (error) salir(error.message);
  if (!data) salir(`La cuenta ${correo} existe en Auth pero no está registrada como tutor. Usa crear-tutor.`);
  return data;
}

async function grupo({ crear }) {
  requerir("periodo", "carrera", "semestre", "grupo");
  const semestre = Number(o.semestre);
  if (!Number.isInteger(semestre) || semestre < 1 || semestre > 14) salir("--semestre debe ser un número de 1 a 14.");
  const clavePeriodo = o.periodo.trim().toUpperCase();
  let { data: periodo, error } = await db.from("periodo_academico").select("id, clave, nombre").eq("clave", clavePeriodo).maybeSingle();
  if (error) salir(error.message);
  if (!periodo) {
    if (!crear) salir(`No existe el periodo ${clavePeriodo}.`);
    if (!o["nombre-periodo"] || !o.inicio || !o.fin) {
      salir(`No existe el periodo ${clavePeriodo}. Para crearlo agrega --nombre-periodo, --inicio y --fin.`);
    }
    ({ data: periodo, error } = await db
      .from("periodo_academico")
      .insert({ clave: clavePeriodo, nombre: o["nombre-periodo"].trim(), inicio: o.inicio, fin: o.fin })
      .select("id, clave, nombre")
      .single());
    if (error) salir(`No se pudo crear el periodo: ${error.message}`);
    console.log(`✓ Periodo creado: ${periodo.nombre} (${periodo.clave})`);
  }
  const filtro = { periodo_id: periodo.id, carrera: o.carrera.trim().toUpperCase(), semestre, clave_grupo: o.grupo.trim().toUpperCase() };
  let { data: g, error: e2 } = await db.from("grupo_periodo").select("id").match(filtro).maybeSingle();
  if (e2) salir(e2.message);
  if (!g) {
    if (!crear) salir("No existe ese grupo en el periodo indicado.");
    ({ data: g, error: e2 } = await db.from("grupo_periodo").insert(filtro).select("id").single());
    if (e2) salir(`No se pudo crear el grupo: ${e2.message}`);
    console.log(`✓ Grupo creado: ${filtro.carrera} ${semestre}.º ${filtro.clave_grupo} en ${periodo.clave}`);
  }
  return { id: g.id, etiqueta: `${filtro.carrera} ${semestre}.º ${filtro.clave_grupo} · ${periodo.clave}` };
}

const comandos = {
  async "crear-tutor"() {
    requerir("correo", "nombre");
    const correo = o.correo.trim().toLowerCase();
    let u = await usuarioPorCorreo(correo);
    let contrasena = null;
    if (!u) {
      contrasena = o.contrasena ?? randomBytes(9).toString("base64url");
      if (contrasena.length < 8) salir("La contraseña debe tener al menos 8 caracteres.");
      const { data, error } = await db.auth.admin.createUser({ email: correo, password: contrasena, email_confirm: true });
      if (error) salir(`No se pudo crear la cuenta: ${error.message}`);
      u = data.user;
      console.log(`✓ Cuenta creada en Auth: ${correo}`);
    } else {
      console.log(`· La cuenta ${correo} ya existía en Auth; se registra como tutor.`);
    }
    const { error } = await db.from("tutor").upsert({ id: u.id, nombre: o.nombre.trim(), habilitado: true });
    if (error) salir(`No se pudo registrar el tutor: ${error.message}`);
    console.log(`✓ Tutor registrado y habilitado: ${o.nombre.trim()}`);
    if (contrasena && !o.contrasena) console.log(`  Contraseña temporal: ${contrasena}  (entrégala de forma segura)`);
  },

  async "asignar-grupo"() {
    requerir("correo");
    const t = await tutorPorCorreo(o.correo);
    const g = await grupo({ crear: true });
    const { error } = await db.from("asignacion_tutor").upsert({ tutor_id: t.id, grupo_periodo_id: g.id, habilitada: true });
    if (error) salir(`No se pudo asignar: ${error.message}`);
    console.log(`✓ ${t.nombre} → ${g.etiqueta}`);
  },

  async "quitar-grupo"() {
    requerir("correo");
    const t = await tutorPorCorreo(o.correo);
    const g = await grupo({ crear: false });
    // No se borra: la asignación se deshabilita y el historial se conserva.
    const { data, error } = await db
      .from("asignacion_tutor")
      .update({ habilitada: false })
      .match({ tutor_id: t.id, grupo_periodo_id: g.id })
      .select("tutor_id");
    if (error) salir(error.message);
    if (!data?.length) salir("Ese tutor no tenía asignado ese grupo.");
    console.log(`✓ Asignación deshabilitada: ${t.nombre} → ${g.etiqueta}`);
  },

  async "deshabilitar-tutor"() {
    requerir("correo");
    const t = await tutorPorCorreo(o.correo);
    const { error } = await db.from("tutor").update({ habilitado: false }).eq("id", t.id);
    if (error) salir(error.message);
    console.log(`✓ Tutor deshabilitado: ${t.nombre} (ya no puede entrar ni ver datos)`);
  },

  async "habilitar-tutor"() {
    requerir("correo");
    const t = await tutorPorCorreo(o.correo);
    const { error } = await db.from("tutor").update({ habilitado: true }).eq("id", t.id);
    if (error) salir(error.message);
    console.log(`✓ Tutor habilitado: ${t.nombre}`);
  },

  async listar() {
    const { data: tutores, error } = await db
      .from("tutor")
      .select("id, nombre, habilitado, asignacion_tutor ( habilitada, grupo:grupo_periodo ( clave_grupo, carrera, semestre, periodo:periodo_academico ( clave ) ) )")
      .order("nombre");
    if (error) salir(error.message);
    const correos = new Map();
    for (let page = 1; ; page++) {
      const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      for (const u of data?.users ?? []) correos.set(u.id, u.email);
      if (!data || data.users.length < 1000) break;
    }
    for (const t of tutores) {
      console.log(`${t.habilitado ? "●" : "○"} ${t.nombre} <${correos.get(t.id) ?? "sin correo"}>${t.habilitado ? "" : " (deshabilitado)"}`);
      for (const a of t.asignacion_tutor ?? []) {
        const g = a.grupo;
        if (g) console.log(`    ${a.habilitada ? "✓" : "✗"} ${g.carrera} ${g.semestre}.º ${g.clave_grupo} · ${g.periodo?.clave ?? ""}`);
      }
    }
  },
};

const comando = comandos[positionals[0]];
if (!comando) {
  console.log("Comandos: " + Object.keys(comandos).join(", "));
  console.log("Ejemplo: node --env-file=scripts/admin/.env.admin scripts/admin/awgst-admin.mjs crear-tutor --correo tutor@itszn.edu.mx --nombre \"Nombre Apellido\"");
  process.exit(positionals[0] ? 1 : 0);
}
await comando();
