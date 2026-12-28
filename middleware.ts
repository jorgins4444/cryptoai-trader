import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const path = request.nextUrl.pathname;
  if (path === "/api/admin/bootstrap" || path === "/setup-admin") return response;

  const { data: { user } } = await supabase.auth.getUser();
  const isLogin = path === "/login";
  const isChangePassword = path === "/trocar-senha";
  const isPasswordApi = path === "/api/auth/change-password";

  const redirectWithCookies = (destination: URL) => {
    const redirect = NextResponse.redirect(destination);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!user) {
    if (isLogin) return response;
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    return redirectWithCookies(new URL("/login", request.url));
  }

  if (user.app_metadata?.role !== "admin") {
    await supabase.auth.signOut();
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    return redirectWithCookies(new URL("/login?error=unauthorized", request.url));
  }

  if (user.app_metadata?.must_change_password === true) {
    if (isChangePassword || isPasswordApi) return response;
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Troca de senha obrigatória." }, { status: 403 });
    return redirectWithCookies(new URL("/trocar-senha", request.url));
  }

  if (isLogin || isChangePassword) {
    return redirectWithCookies(new URL("/", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
