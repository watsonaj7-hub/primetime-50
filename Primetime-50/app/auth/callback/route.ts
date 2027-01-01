import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signInLanding } from "@/lib/auth/landing";
export async function GET(request: Request) {
  const url = new URL(request.url);
  let destination = "/login?error=callback";
  try {
    const supabase = await createClient();
    const code = url.searchParams.get("code");
    const token_hash = url.searchParams.get("token_hash");
    const type = url.searchParams.get("type");
    const result = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : token_hash && (type === "signup" || type === "magiclink" || type === "email")
        ? await supabase.auth.verifyOtp({ token_hash, type })
        : null;
    if (result && !result.error && result.data.user && result.data.session) {
      destination = await signInLanding(supabase, result.data.user.id, url.searchParams.get("next"));
    }
  } catch { /* Never echo provider errors or tokens. */ }
  const origin = process.env.NEXT_PUBLIC_APP_URL || url.origin;
  return NextResponse.redirect(new URL(destination, origin));
}
