const fs=require("fs"),crypto=require("crypto"),postgres=require("postgres")
const env=k=>process.env["PRIMETIME50_PRODUCTION_"+k],ref=process.argv[2]
let stage="target",sql
function check(x){if(!x)throw Error("guard")}
async function run(){
check(ref && process.env.VERCEL_ENV==="production" && env("SUPABASE_PROJECT_REF")===ref && env("SUPABASE_URL")==="https://"+ref+".supabase.co" && process.env.NEXT_PUBLIC_APP_URL==="https://primetime-50-new.vercel.app")
const u=new URL(env("POSTGRES_URL"))
check(u.username==="postgres."+ref && u.hostname.endsWith(".pooler.supabase.com"))
u.search=""
stage="sources"
const dir="supabase/migrations/",files=fs.readdirSync(dir).filter(f=>f.endsWith(".sql")).sort(),src=files.map(f=>fs.readFileSync(dir+f,"utf8"))
check(files.length===9 && crypto.createHash("sha256").update(src.join("")).digest("hex")==="b01134209752a64d042062b1a821967a3f9603d123c8d91b2a0132f13cf847b4")
stage="auth"
const auth=await fetch(env("SUPABASE_URL")+"/auth/v1/settings",{headers:{apikey:env("SUPABASE_ANON_KEY")}})
check(auth.ok)
console.log("PF_AUTH",auth.status,(await auth.json()).external?.email)
stage="certificate"
let ca
for(const url of ["https://supabase.com/downloads/prod-ca-2021.crt","https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt","https://supabase-downloads.s3.ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt"]){
try{
const cert=new crypto.X509Certificate(Buffer.from(await (await fetch(url,{signal:AbortSignal.timeout(5000)})).arrayBuffer()))
if(cert.ca && cert.serialNumber==="6CBC4CA1DEB63F692D0A2024C67289C2D13D54F6" && cert.verify(cert.publicKey)){ca=cert.toString();break}
}catch{}
}
check(ca)
stage="connect"
sql=postgres(u.href,{ssl:{rejectUnauthorized:true,ca,servername:u.hostname},prepare:false,max:1,connect_timeout:15,onnotice:()=>{}})
await sql.begin(async t=>{
await t.unsafe("set local lock_timeout='5s'")
await t.unsafe("select pg_advisory_xact_lock(51303627)")
stage="preflight"
const [row]=await t.unsafe("select (select count(*)::int from pg_tables where schemaname='public') tables, exists(select 1 from auth.users) users, to_regclass('supabase_migrations.schema_migrations') is not null ledger")
console.log("PF_BEFORE",row.tables,row.users,row.ledger)
check(!row.tables && !row.users)
if(row.ledger)check(!(await t.unsafe("select 1 from supabase_migrations.schema_migrations limit 1")).length)
await t.unsafe("create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations(version text primary key, statements text[], name text)")
for(let i=0;i<files.length;i++){
const [,v,n]=files[i].match(/^(\d+)_(.+)\.sql$/)
stage=v
await t.unsafe(src[i]).simple()
await t.unsafe("insert into supabase_migrations.schema_migrations(version,name,statements) values ($1,$2,array[$3::text])",[v,n,src[i]])
}
stage="rls"
const [res]=await t.unsafe("select count(*)::int n,bool_and(rowsecurity) secured from pg_tables where schemaname='public'")
check(res.n===28&&res.secured)
await t.unsafe("notify pgrst,'reload schema'")
})
stage="verify"
const [r]=await sql.unsafe("select count(*)::int n from supabase_migrations.schema_migrations")
check(r.n===9)
console.log("PF_COMMIT",r.n,28,"RLS")
}
run().catch(e=>{console.log("PF_STOP",stage,String(e.code||"guard").slice(0,40),e.position||"");process.exitCode=1}).finally(()=>sql?.end())