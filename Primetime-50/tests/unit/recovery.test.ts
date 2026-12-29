import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { requestReset, setPassword } from "@/app/actions/password";
import { GET } from "@/app/auth/recover/route";
import { initialState } from "@/lib/types/mutation";

const jar = vi.hoisted(()=>new Map<string,{value:string;httpOnly:boolean;maxAge:number}>());
vi.mock("next/headers",()=>({cookies:async()=>({
  getAll:()=>Array.from(jar,([name,item])=>({name,value:item.value})),
  set:(name:string,value:string,options:{httpOnly:boolean;maxAge:number})=>{
    if (!options.maxAge) jar.delete(name);
    else jar.set(name,{value,...options});
  },
  delete:(name:string)=>jar.delete(name)
})}));
const origin="https://uat.example.test";
const email=new FormData();
email.set("email","member@example.test");
beforeEach(()=>{
  jar.clear();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","https://auth.example.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY","fixture");
  vi.stubEnv("NEXT_PUBLIC_APP_URL",origin);
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs()});

it("keeps the recovery verifier separate and exchanges it through the SDK",async()=>{
  let challenge="",verifier="",redirectTo="";
  vi.stubGlobal("fetch",vi.fn(async (input:string,init:RequestInit)=>{
    const url=new URL(input);
    const body=JSON.parse(String(init.body));
    if(url.pathname.endsWith("/recover")){
      redirectTo=url.searchParams.get("redirect_to")??"";
      challenge=body.code_challenge;
      return Response.json({});
    }
    if(url.pathname.endsWith("/token") && body.auth_code==="fixture-code"){
      verifier=body.code_verifier;
      return Response.json({access_token:"fixture-access",refresh_token:"fixture-refresh",expires_in:3600,token_type:"bearer",user:{id:"test"}});
    }
    throw Error("Unexpected provider call");
  }));
  expect((await requestReset(initialState,email)).status).toBe("success");
  expect(redirectTo).toBe(origin+"/auth/recover");
  expect(jar.get("pf-recovery-code-verifier")?.httpOnly).toBe(true);
  const response=await GET(new Request(redirectTo+"?code=fixture-code&next=https://example.org"));
  expect(verifier).toBeTruthy();
  expect(createHash("sha256").update(verifier).digest("base64url")).toBe(challenge);
  expect(response.headers.get("location")).toBe(origin+"/reset-password");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(jar.get("pf-recovery")).toMatchObject({httpOnly:true,maxAge:900});
  expect(jar.has("pf-recovery-code-verifier")).toBe(false);
});
it("does not reveal whether the submitted address exists",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({})));
  const success=await requestReset(initialState,email);
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({message:"User not found"},{status:400})));
  expect(await requestReset(initialState,email)).toEqual(success);
});
it("rejects a password change with no recovery session",async()=>{
  const form=new FormData();
  form.set("password","test-only-long-password");
  form.set("confirmation","test-only-long-password");
  expect(await setPassword("reset",initialState,form)).toMatchObject({status:"error",message:expect.stringContaining("expired")});
});
