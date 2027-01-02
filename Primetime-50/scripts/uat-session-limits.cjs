const env=process.env,assert=require("node:assert/strict"),ref=env.SUPABASE_PROJECT_REF;
let stage="scope";
(async()=>{
 assert(ref==="asnikduabnotbvkdmaxm" && env.VERCEL_ENV==="preview" && env.NEXT_PUBLIC_SUPABASE_URL==="https://"+ref+".supabase.co");
 const url=new URL(env.POSTGRES_URL);
 assert(url.username==="postgres."+ref||url.hostname==="db."+ref+".supabase.co");
 stage="connect";
 const db=require("postgres")(env.POSTGRES_URL,{prepare:false,max:1,connect_timeout:12,ssl:"require",onnotice:()=>{}});
 try{
 await db.begin(async tx=>{
 const [r]=await tx`select to_regprocedure('public.pf_session(text)') is null as fresh`;
 if(r.fresh){
 stage="migration";
 await tx.unsafe(require("fs").readFileSync("supabase/migrations/20270102000100_session_limits.sql","utf8"));
 }
 stage="verify";
 const [checks]=await tx`select has_function_privilege('authenticated','public.pf_session(text)','execute') as allowed,
 has_function_privilege('anon','public.pf_session(text)','execute') as exposed,
 has_table_privilege('authenticated','pf_security.activity','update') as writable,
 has_table_privilege(current_user,'auth.sessions','select') as readable`;
 assert(checks.allowed&&!checks.exposed&&!checks.writable&&checks.readable);
 await tx`notify pgrst, 'reload config'`;
 await tx`notify pgrst, 'reload schema'`;
 });
 console.log("PF_MIGRATION_OK");
 }finally{await db.end({timeout:2})}
})().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,28));process.exitCode=1});
