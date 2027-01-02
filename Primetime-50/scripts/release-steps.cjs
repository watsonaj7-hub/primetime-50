const env=process.env,assert=require("node:assert/strict"),ref=env.PRIMETIME50_PRODUCTION_SUPABASE_PROJECT_REF;
let stage="scope";
(async()=>{
 assert(ref==="qcnaofccuwzxxjugkcyw" && env.VERCEL_ENV==="production" && env.PRIMETIME50_PRODUCTION_SUPABASE_URL==="https://"+ref+".supabase.co");
 const url=new URL(env.PRIMETIME50_PRODUCTION_POSTGRES_URL);
 assert(url.username==="postgres."+ref||url.hostname==="db."+ref+".supabase.co");
 stage="connect";
 const db=require("postgres")(env.PRIMETIME50_PRODUCTION_POSTGRES_URL,{prepare:false,max:1,connect_timeout:12,ssl:"require",onnotice:()=>{}});
 try{
 await db.begin(async tx=>{
 await tx`set local lock_timeout = '5s'`;
 const [r]=await tx`select to_regprocedure('public.push_step_total(integer,date)') is null as fresh`;
 if(r.fresh){
 stage="migration";
 await tx.unsafe(require("fs").readFileSync("supabase/migrations/20270101000600_steps.sql","utf8"));
 }
 stage="verify";
 const rows=await tx`select relrowsecurity as secure,has_table_privilege('anon',oid,'select') as exposed from pg_class where oid in ('public.step_days'::regclass,'public.step_goals'::regclass,'public.step_links'::regclass)`;
 assert(rows.length===3&&rows.every(r=>r.secure&&!r.exposed));
 const [priv]=await tx`select has_column_privilege('authenticated','public.step_links','fingerprint','select') as exposed,has_function_privilege('anon','public.link_step_device(text,text,text)','execute') as pairing`;
 assert(!priv.exposed&&!priv.pairing);
 await tx`notify pgrst, 'reload schema'`;
 });
 console.log("PF_MIGRATION_OK");
 }finally{await db.end({timeout:2})}
})().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,28));process.exitCode=1});
