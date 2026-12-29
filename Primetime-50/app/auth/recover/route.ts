import { NextResponse } from "next/server";
import { clearRecovery, recoveryClient, recoveryOrigin } from "@/lib/auth/recovery";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const hash = params.get("token_hash");
  let verified = false;
  try {
    const client = await recoveryClient();
    if (code && !hash && !params.has("error")) {
      const {data,error} = await client.auth.exchangeCodeForSession(code);
      verified = !error && !!data.session && "redirectType" in data && data.redirectType === "recovery";
    } else if (hash && !code && params.get("type") === "recovery" && !params.has("error")) {
      const {data,error} = await client.auth.verifyOtp({type:"recovery",token_hash:hash});
      verified = !error && !!data.session;
    }
  } catch { /* Never return a token or provider error to the browser. */ }
  if (!verified) await clearRecovery();
  const destination = verified ? "/reset-password" : "/forgot-password?error=expired";
  const response = NextResponse.redirect(new URL(destination,recoveryOrigin()),303);
  response.headers.set("Cache-Control","private, no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  return response;
}
