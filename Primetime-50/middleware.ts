import { sessionCookies, sessionOptions, legacyName } from "@/lib/supabase/session-cookie";
import { safeNext } from "@/lib/auth/redirect";
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { supabaseConfig } from "@/lib/config/public";

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

const protectedPrefixes = ["/admin", "/workout", "/nutrition", "/progress", "/coach", "/settings", "/onboarding"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (request.nextUrl.pathname.startsWith("/api/")) return response;
  const isProtected = protectedPrefixes.some(prefix => request.nextUrl.pathname === prefix || request.nextUrl.pathname.startsWith(`${prefix}/`));
  const config = supabaseConfig();
  const retireLegacy = (res: NextResponse) => {
    if (config) {
      const old = legacyName(config.url);
      for (const { name } of request.cookies.getAll()) {
        if (name === old || (name.startsWith(old + ".") && /^\d+$/.test(name.slice(old.length + 1)))) {
          res.cookies.delete(name);
        }
      }
    }
    return res;
  };
  const loginRedirect = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    const { pathname, search } = request.nextUrl;
    url.searchParams.set("next", safeNext(pathname + search, safeNext(pathname)));
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return retireLegacy(redirect);
  };
  if (!config) return isProtected ? loginRedirect() : response;
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: sessionCookies(config.url),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, sessionOptions(options, value)));
      }
    }
  });

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (isProtected && !user) return loginRedirect();
    if (user && !request.nextUrl.pathname.startsWith("/auth/") &&
        !["/login","/register","/forgot-password","/reset-password"].includes(request.nextUrl.pathname)) {
      const status = await supabase.rpc("pf_session", {action:"check"});
      if (status.error?.code === "PT403") {
        const target = new URL("/auth/verify",request.url);
        target.searchParams.set("next",safeNext(request.nextUrl.pathname+request.nextUrl.search,"/"));
        const result=NextResponse.redirect(target,303);
        response.cookies.getAll().forEach(cookie=>result.cookies.set(cookie));
        result.headers.set("Cache-Control","private, no-store");
        return result;
      }
      if (status.status === 401 || status.error?.code === "PT401") {
        await supabase.auth.signOut({scope:"local"}).catch(()=>{});
        const redirect = NextResponse.redirect(new URL("/login?expired=1",request.url),303);
        response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));
        redirect.headers.set("Cache-Control","private, no-store");
        return redirect;
      }
      if (status.error || !status.data) return new NextResponse("Unable to verify session. Try again.",{status:503,headers:{"Cache-Control":"private, no-store"}});
    }
    if (user && (request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/"))) {
      const { data, error } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
      if (error || data?.role !== "admin") return new NextResponse("Access denied.", { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
  } catch {
    if (isProtected) return loginRedirect();
  }
  response.headers.set("Cache-Control", "private, no-store");
  return retireLegacy(response);
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
