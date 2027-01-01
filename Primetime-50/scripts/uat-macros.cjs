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
 const [r]=await tx`select to_regprocedure('public.nutrition_week(date,text)') is null as fresh`;
 if(r.fresh){
 stage="migration";
 await tx.unsafe(require("fs").readFileSync("supabase/migrations/20270101000500_macro_goals.sql","utf8"));
 }
 stage="verify";
 await tx`select daily_activity from public.profiles limit 0`;
 await tx`select basis from public.nutrition_cards limit 0`;
 const [rpc]=await tx`select has_function_privilege('anon','public.nutrition_week(date,text)','execute') as exposed, has_function_privilege('authenticated','public.nutrition_week(date,text)','execute') as allowed`;
 assert(!rpc.exposed && rpc.allowed);
 const [check]=await tx`select relrowsecurity as secure,has_table_privilege('anon','public.nutrition_cards','select') as exposed from pg_class where oid='public.nutrition_cards'::regclass`;
 assert(check.secure&&!check.exposed);
 await tx`select kcal,carb_tenths,fat_tenths,meal_slot from public.nutrition_entries limit 0`;
 const [policy]=await tx`select count(*) as n from pg_policies where tablename='nutrition_cards' and policyname='own_cards'`;
 stage="policy"; assert.equal(Number(policy.n),1);
 await tx`notify pgrst, 'reload schema'`;
 });
 console.log("PF_MIGRATION_OK");
 }finally{await db.end({timeout:2})}
})().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,28));process.exitCode=1});
