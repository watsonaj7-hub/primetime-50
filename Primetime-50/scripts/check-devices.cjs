const {chromium,expect}=require("@playwright/test"), {createClient}=require("@supabase/supabase-js"),crypto=require("crypto"),fs=require("fs"),cp=require("child_process"),assert=require("assert/strict");
const env=process.env, ref=env.SUPABASE_PROJECT_REF, url=env.NEXT_PUBLIC_SUPABASE_URL, api="http://localhost:3199";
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
stage="inventory"
const list=async client=>{
 const result=await client.rpc("pf_devices",{intent:"list"})
 if(result.error)throw result.error
 return result.data
}
const snapshot=await list(a)
assert.equal(snapshot.sessions.length,2)
assert.equal(snapshot.sessions.filter(x=>x.current).length,1)
const handle=snapshot.sessions.find(x=>!x.current).id
assert.deepEqual(Object.keys(snapshot.sessions[0]).sort(),["current","device","id","last","started"])
const outsider=await list(other)
assert.equal(outsider.sessions.length,1)
assert.equal((await other.rpc("pf_devices",{intent:"revoke",target:handle})).status,404)
assert.equal((await other.rpc("pf_devices",{intent:"revoke",target:outsider.sessions[0].id})).status,404)
assert.equal((await list(a)).sessions.length,2)
const anon=createClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
assert((await anon.rpc("pf_devices",{intent:"list"})).error)
console.log("PF_DEVICE_ISOLATION_OK")
stage="session-page"
await p.goto("/settings",{waitUntil:"networkidle"})
const panel=p.getByRole("region",{name:"Devices and security"})
await panel.getByText("· This session").waitFor()
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
stage="other-browser"
const desktop=await b.newContext({viewport:{width:1366,height:900},baseURL:api,userAgent:"Mozilla/5.0 (Windows NT 10.0) Firefox/130.0"})
const tab=await desktop.newPage()
tab.setDefaultTimeout(12000)
await tab.goto("/login?next=/settings",{waitUntil:"networkidle"})
await tab.getByLabel("Email address").fill(email)
await tab.getByLabel("Password",{exact:true}).fill(password)
await tab.getByRole("button",{name:"Sign in",exact:true}).click()
await tab.waitForURL(api+"/settings")
await tab.getByRole("region",{name:"Devices and security"}).getByText("· This session").waitFor()
stage="alert"
await p.bringToFront()
await p.evaluate(()=>window.dispatchEvent(new Event("pf-device-update")))
await p.getByText("Another sign-in to your account").waitFor()
await click("Dismiss")
await expect(p.getByText("Another sign-in to your account")).toHaveCount(0)
await click("Refresh sessions")
await panel.getByRole("button",{name:/^Sign out Firefox on Windows/}).waitFor()
console.log("PF_LOGIN_ALERT_OK")
stage="single"
p.once("dialog",d=>d.accept())
await panel.getByRole("button",{name:/^Sign out Firefox on Windows/}).click()
await panel.getByText("Session signed out of PrimeTime50.").waitFor()
assert.equal((await desktop.request.get(api+"/api/profile")).status(),401)
assert.equal((await context.request.get(api+"/api/profile")).status(),200)
assert.equal((await list(a)).sessions.length,2)
await panel.getByText("Remote sign-out",{exact:true}).waitFor()
console.log("PF_ONE_REVOKED_OK")
stage="all-others"
p.once("dialog",d=>d.accept())
await click("Sign out all other sessions")
await panel.getByText("All other sessions signed out.").waitFor()
assert.equal((await a.from("profiles").select("user_id")).status,401)
assert.equal((await context.request.get(api+"/api/profile")).status(),200)
assert.equal((await list(other)).sessions.length,1)
await p.reload({waitUntil:"networkidle"})
await panel.getByText("· This session").waitFor()
await expect(panel.getByText("Remote sign-out",{exact:true})).toHaveCount(2)
await expect(p.getByText("Another sign-in to your account")).toHaveCount(0)
console.log("PF_OTHERS_HISTORY_OK")
}
main().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,30),"" );process.exitCode=1}).finally(async()=>{
server?.kill();await b?.close().catch(()=>{})
let removed=0
for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(!error)removed++}
console.log("PF_CLEAN",removed,ids.length)
if(removed!==ids.length)process.exitCode=1
})
