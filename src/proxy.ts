import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Renueva la sesión de Supabase en cada petición y envía a la pantalla de
 * acceso a quien no tenga sesión. Es una comprobación optimista: cada página,
 * acción y Route Handler vuelve a validar al tutor y la base aplica RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !clave) return response;

  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(lista) {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const ruta = request.nextUrl.pathname;
  const esPublica = ruta.startsWith("/iniciar-sesion") || ruta.startsWith("/api/");

  if (!data?.claims && !esPublica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/iniciar-sesion";
    destino.search = ruta && ruta !== "/" ? `?siguiente=${encodeURIComponent(ruta)}` : "";
    return NextResponse.redirect(destino);
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logos/|formatos/).*)"],
};
