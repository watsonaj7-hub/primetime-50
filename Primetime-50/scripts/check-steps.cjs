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
const p=await b.newPage({viewport:{width:375,height:812},baseURL:api,timezoneId:"Australia/Melbourne"})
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
stage="home steps"
await click("Set step goal")
await fill("steps","8000")
await click("Save step goal")
await p.getByText("Goal 8,000",{exact:true}).waitFor()
await click("Log steps")
await fill("steps","3600")
await click("Save steps")
await p.getByText("4,400 to go",{exact:true}).waitFor()
await p.getByRole("link",{name:"View steps"}).click()
await p.getByText("4,400 to go",{exact:true}).waitFor()
const date=await p.getByLabel("Step date").inputValue()
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
console.log("PF_DAILY_STEPS_OK")
stage="pair"
await p.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async value=>{window.testCopy=value}}}))
await click("Create connection")
await p.getByText("Waiting for first sync").waitFor()
async function copy(name){
 await click("Copy "+name)
 return p.evaluate(()=>{const text=window.testCopy;window.testCopy=null;return text})
}
const endpoint=await copy("POST URL")
assert(endpoint===url+"/rest/v1/rpc/push_step_total")
const apikey=await copy("apikey")
assert(apikey===env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const token=await copy("x-step-key")
async function push(key,steps,extra={}){
 const res=await fetch(endpoint,{method:"POST",headers:{apikey,"x-step-key":key,"Content-Type":"application/json"},body:JSON.stringify({steps,...extra})})
 return res.status
}
stage="push"
const firstStatus=await push(token,5000)
console.log("PF_RECEIVER_HTTP",firstStatus)
assert.equal(firstStatus,204)
assert.equal(await push(token,5000),204)
assert.equal(await push(token,5500),204)
assert(await push(token,-1)>=400)
assert(await push(token,6000,{day:"2001-01-01"})>=400)
assert(await push("invalid",6000)>=400)
const counts=async()=> (await a.from("step_days").select("day,manual,tracked,source").eq("day",date).single()).data
const saved=await counts()
assert(saved.manual===3600&&saved.tracked===5500&&saved.source==="Apple Health")
console.log("PF_APPLE_REPEAT_OVERRIDE_OK")
stage="isolation"
for(const table of ["step_goals","step_days","step_links"]){
 const hidden=await other.from(table).select("user_id").eq("user_id",ids[0])
 assert.deepEqual(hidden.data,[])
}
assert((await a.from("step_links").select("fingerprint")).error)
assert((await other.from("step_days").upsert({user_id:ids[0],day:date,manual:100})).error)
console.log("PF_STEP_PRIVACY_OK")
stage="restore"
await click("Check sync")
await click("Use synced total (5,500)")
await p.getByText("2,500 to go",{exact:true}).waitFor()
await click("Hide setup values")
await click("Android Health Connect")
p.once("dialog",d=>d.accept())
await click("Replace connection")
await p.getByRole("button",{name:"Copy x-step-key"}).waitFor()
const android=await copy("x-step-key")
stage="android"
assert(await push(token,7000)>=400)
assert.equal(await push(android,8300),204)
await click("Check sync")
await p.getByText("Goal reached",{exact:true}).waitFor()
assert((await counts()).source==="Tracker")
p.once("dialog",d=>d.accept())
await click("Disconnect")
await p.getByText(/Disconnected. Remove/).waitFor()
assert(await push(android,9000)>=400)
assert((await counts()).tracked===8300)
console.log("PF_ANDROID_ROTATE_DISCONNECT_OK")
stage="csv"
await p.getByText("Import daily totals from CSV").click()
await p.getByLabel("Step CSV").setInputFiles({name:"demo.csv",mimeType:"text/csv",buffer:Buffer.from("Date,Steps\n"+date+",8888")})
await click("Import steps")
await p.getByText("Imported 1 daily totals.").waitFor()
assert((await counts()).tracked===8888)
await click("Previous day")
await p.getByText("No entry yet").waitFor()
await click("Next day")
await p.getByText("Goal reached",{exact:true}).waitFor()
await p.setViewportSize({width:1366,height:900})
await p.goto("/",{waitUntil:"networkidle"})
await p.locator("p").filter({hasText:/8,888\s*steps/}).first().waitFor()
console.log("PF_CSV_HISTORY_HOME_OK")
}
main().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,30),String(e.message).match(/lib[\w.-]+\.so[\d.]*/)?.[0]||"",String(e.message).match(/waiting for [^\n]{1,80}/)?.[0]||"");process.exitCode=1}).finally(async()=>{
server?.kill();await b?.close().catch(()=>{})
let removed=0
for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(!error)removed++}
console.log("PF_CLEAN",removed,ids.length)
if(removed!==ids.length)process.exitCode=1
})
