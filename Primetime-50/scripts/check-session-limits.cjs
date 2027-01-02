const {chromium,expect}=require("@playwright/test"), {createClient}=require("@supabase/supabase-js"),crypto=require("crypto"),fs=require("fs"),cp=require("child_process"),assert=require("assert/strict");
const env=process.env, ref=env.SUPABASE_PROJECT_REF, url=env.NEXT_PUBLIC_SUPABASE_URL, api="http://127.0.0.1:3199";
const ids=[];
let stage="target",admin,server,b;
async function main(){
assert(ref==="asnikduabnotbvkdmaxm"&&env.VERCEL_ENV==="preview"&&url==="https://"+ref+".supabase.co"&&env.SUPABASE_PROJECT_REF===ref)
admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})
const other=createClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
const email="preview-"+crypto.randomUUID()+"@example.com",password=crypto.randomUUID()+"X9a!"
stage="accounts"
for(const e of [email,"other-"+email]){
 const {data,error}=await admin.auth.admin.createUser({email:e,password,email_confirm:true})
 if(error)throw error
 ids.push(data.user.id)
}
assert(!(await other.auth.signInWithPassword({email:"other-"+email,password})).error)
stage="privacy"
const row={user_id:ids[0],logged_on:"2026-01-01",sleep:"Fair",energy:"Steady",soreness:"Mild",discomfort:false}
const a=createClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
assert(!(await a.auth.signInWithPassword({email,password})).error)
const first=await a.from("daily_readiness").insert(row).select().single()
if(first.error)throw first.error
assert.equal(first.data.sleep,"Fair")
assert.deepEqual((await other.from("daily_readiness").select("*").eq("user_id",ids[0])).data,[])
assert.equal((await other.from("daily_readiness").insert({...row,logged_on:"2026-01-02"})).error?.code,"42501")
console.log("PF_ISOLATION_OK")
stage="browser-install"
const tmp=fs.mkdtempSync("/tmp/pf-")
const res=await fetch("https://registry.npmjs.org/@sparticuz/chromium/-/chromium-138.0.2.tgz")
assert(res.ok)
const archive=Buffer.from(await res.arrayBuffer())
assert.equal(crypto.createHash("sha256").update(archive).digest("hex"),"fb4ffb1d25cb5db3ff74211b0c63c85861a19a090045227e6648c3c4bc6321e6")
const libs=cp.execFileSync("tar",["xzO","package/bin/al2023.tar.br"],{input:archive,maxBuffer:80000000})
cp.execFileSync("tar",["xf","-","-C",tmp],{input:require("zlib").brotliDecompressSync(libs)})
const br=cp.execFileSync("tar",["xzO","package/bin/chromium.br"],{input:archive,maxBuffer:80000000})
assert.equal(crypto.createHash("sha256").update(br).digest("hex"),"c493fc6cba2f3b5f20875ff7c4b05ff687330ae678c820c40bd2622aad9bae5b")
fs.writeFileSync(tmp+"/chrome",require("zlib").brotliDecompressSync(br),{mode:0o755})
stage="browser"
b=await chromium.launch({executablePath:tmp+"/chrome",args:["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"],env:{PATH:env.PATH,HOME:tmp,LD_LIBRARY_PATH:tmp+"/lib",LANG:"en_US.UTF-8"}})
server=cp.spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","-p","3199"],{stdio:"ignore",env:{...env,NEXT_PUBLIC_APP_URL:api}})
for(let i=0;i<35;i++){if(await fetch(api+"/login").then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,500))}
const context=await b.newContext({viewport:{width:375,height:812},baseURL:api,timezoneId:"Australia/Melbourne"})
const p=await context.newPage()
p.setDefaultTimeout(13000)
const click=name=>p.getByRole("button",{name,exact:true}).click()
const login=async next=>{
 await p.goto("/login?next="+next,{waitUntil:"networkidle"})
 await p.getByLabel("Email address").fill(email)
 await p.getByLabel("Password",{exact:true}).fill(password)
 await click("Sign in")
 await p.waitForURL(api+next)
}
stage="login"
await login("/onboarding")
stage="onboard"
const fill=(name,v)=>p.locator('[name="'+name+'"]').fill(v)
const choose=(name,v)=>p.locator('[name="'+name+'"]').selectOption(v)
await fill("display_name","Preview Member");await fill("date_of_birth","1965-04-12");await choose("sex","male");await fill("height_cm","175");await fill("weight_kg","82");await click("Continue")
await choose("fitness_level","beginner");await choose("primary_goal","body_recomposition");await choose("daily_activity","mostly_seated");await choose("training_location","home");await fill("training_days_per_week","3");await fill("preferred_session_minutes","45");await click("Continue")
await choose("health_status","none_reported");await p.getByLabel("Dumbbells",{exact:true}).check();await p.getByLabel("Bodyweight",{exact:true}).check();await click("Continue");await click("Save profile");await p.waitForURL(api+"/")
stage="profile"
await p.locator("h1").filter({hasText:"Preview"}).waitFor()
await p.getByText("0 of 3 training days").waitFor()
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
console.log("PF_PROFILE_HOME_OK")
stage="cards"
await p.goto("/session",{waitUntil:"networkidle"})
for(const name of ["My row","My press"]){
 await p.getByLabel("Exercise name",{exact:true}).fill(name)
 await click("Add")
}
await click("Move My press up")
await click("Start session")
const cards=p.locator("#manual-cards section")
await expect(cards).toHaveCount(2)
await expect(cards.first()).toHaveAccessibleName("My press")
await expect(cards.last()).toHaveAccessibleName("My row")
await expect(p.getByRole("checkbox")).toHaveCount(6)
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
const tick=label=>p.getByRole("checkbox",{name:label,exact:true})
async function log(label,reps,kg){
 await p.getByLabel(label+" reps").fill(reps)
 await p.getByLabel(label+" kg").fill(kg)
 await tick(label).click()
 await expect(tick(label)).toBeChecked()
 await expect(tick(label)).toHaveClass(/bg-green-500/)
}
await tick("My press set 1").click()
await expect(tick("My press set 1")).not.toBeChecked()
await log("My press set 2","6","14")
await expect(p.getByRole("timer",{name:"Rest remaining"})).toHaveText(/01:(30|2[0-9])/)
await click("Skip")
await log("My row set 1","10","0")
await p.getByLabel("My press set 1 reps").fill("8")
await p.getByLabel("My press · optional note").fill("Test note")
console.log("PF_CARDS_375_OK")
stage="security-scope"
const address=new URL(env.POSTGRES_URL)
assert(address.username==="postgres."+ref||address.hostname==="db."+ref+".supabase.co")
const db=require("postgres")(env.POSTGRES_URL,{prepare:false,max:1,connect_timeout:12,ssl:"require",onnotice:()=>{}})
try {
 const age=async (id,seconds,workout)=>{
   const result=await db`update pf_security.activity x set touched=now()-make_interval(secs=>${seconds}::int)
     from auth.sessions s where x.sid=s.id and s.user_id=${id}::uuid and x.workout=${workout} returning true as ok`
   assert(result.length>0)
 }
 const wake=async()=>p.evaluate(()=>window.dispatchEvent(new Event("pageshow")))
 stage="idle"
 const initial=await other.rpc("pf_session",{action:"activity"})
 assert(initial.data.remaining>895000 && initial.data.remaining<=900000)
 assert(initial.data.absolute<=43200000 && initial.data.absolute>42500000)
 await age(ids[1],901,false)
 assert.equal((await other.from("profiles").select("user_id")).status,401)
 assert.equal((await other.rpc("pf_session",{action:"workout"})).status,401)
 assert(!(await other.auth.refreshSession()).error)
 assert.equal((await other.from("profiles").select("user_id")).status,401)
 console.log("PF_15M_DATA_API_REFRESH_DENIED")
 stage="workout"
 await age(ids[0],1690,true)
 await wake()
 await p.getByRole("heading",{name:"Are you still there?"}).waitFor()
 await p.getByText("Workout paused. Resume it after signing in.").waitFor()
 assert.equal((await a.from("paused_sessions").select("slot")).data.length,1)
 console.log("PF_30M_WARNING_PAUSE_OK")
 stage="stay"
 await click("Stay signed in")
 await p.getByRole("button",{name:"Resume session"}).click()
 await expect(tick("My press set 2")).toBeChecked()
 console.log("PF_STAY_RESUME_OK")
 stage="tab"
 const second=await p.context().newPage()
 await second.goto(api+"/",{waitUntil:"networkidle"})
 stage="second-warning"
 await age(ids[0],1690,true)
 await wake()
 await p.getByText("Workout paused. Resume it after signing in.").waitFor()
 stage="expire"
 await age(ids[0],1801,true)
 assert.equal((await p.request.get(api+"/api/profile")).status(),401)
 await wake()
 await p.waitForURL(/\/login\?expired=1/)
 await second.waitForURL(/\/login/,{timeout:12000})
 console.log("PF_SERVER_EXPIRED_MULTITAB_OK")
 stage="recover"
 await login("/session")
 await click("Resume session")
 await expect(tick("My press set 2")).toBeChecked()
 await expect(p.getByLabel("My press set 1 reps")).toHaveValue("8")
 await expect(p.getByLabel("My press · optional note")).toHaveValue("Test note")
 console.log("PF_RELOGIN_RESTORE_OK")
}finally{await db.end({timeout:2})}
}
main().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,30),String(e.message).match(/lib[\w.-]+\.so[\d.]*/)?.[0]||"",String(e.message).match(/waiting for [^\n]{1,80}/)?.[0]||"");process.exitCode=1}).finally(async()=>{
server?.kill();await b?.close().catch(()=>{})
let removed=0
for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(!error)removed++}
console.log("PF_CLEAN",removed,ids.length)
if(removed!==ids.length)process.exitCode=1
})
