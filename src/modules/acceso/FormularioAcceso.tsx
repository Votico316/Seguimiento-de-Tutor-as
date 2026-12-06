"use client";
import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { Boton } from "@/shared/ui/boton";
import { Campo, Entrada } from "@/shared/ui/campos";
import { Aviso } from "@/shared/ui/elementos";
import { iniciarSesion, type EstadoAcceso } from "./acceso.actions";

export function FormularioAcceso({ siguiente, noAutorizado }: { siguiente?: string; noAutorizado?: boolean }) {
  const [estado, accion, pendiente] = useActionState<EstadoAcceso, FormData>(iniciarSesion, {
    mensaje: noAutorizado ? "Tu cuenta no está autorizada para usar el sistema." : undefined,
  });

  return (
    <form action={accion} className="w-[min(100%,390px)]" noValidate>
      <h2>Iniciar sesión</h2>
      <p className="mt-2 mb-[27px] text-muted">Acceso para tutores del programa institucional.</p>
      {siguiente ? <input type="hidden" name="siguiente" value={siguiente} /> : null}
      <div className="grid gap-4">
        <Campo etiqueta="Correo institucional" htmlFor="correo" error={estado.campos?.correo}>
          <Entrada
            id="correo"
            name="correo"
            type="email"
            autoComplete="username"
            placeholder="tutor@example.com"
            defaultValue={estado.correo}
            aria-invalid={!!estado.campos?.correo}
            required
          />
        </Campo>
        <Campo etiqueta="Contraseña" htmlFor="contrasena" error={estado.campos?.contrasena}>
          <Entrada
            id="contrasena"
            name="contrasena"
            type="password"
            autoComplete="current-password"
            placeholder="Escriba su contraseña"
            aria-invalid={!!estado.campos?.contrasena}
            required
          />
        </Campo>
      </div>
      {estado.mensaje ? (
        <Aviso tono="error" className="mt-4">
          {estado.mensaje}
        </Aviso>
      ) : null}
      <Boton type="submit" className="mt-[26px] w-full" disabled={pendiente}>
        <LogIn aria-hidden="true" />
        {pendiente ? "Verificando…" : "Entrar"}
      </Boton>
    </form>
  );
}
