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
stage="counter"
const hash=crypto.randomBytes(32).toString("hex")
const reserve=(succeeded=false)=>admin.rpc("pf_login_attempt",{subject_hash:hash,succeeded})
try{
 assert((await other.rpc("pf_login_attempt",{subject_hash:hash,succeeded:true})).error)
 const attempts=await Promise.all(Array.from({length:6},()=>reserve()))
 assert(attempts.every(r=>!r.error))
 assert.equal(attempts.filter(r=>r.data===true).length,5)
 assert.equal((await reserve()).data,false)
 assert.equal((await reserve(true)).data,true)
 assert.equal((await reserve()).data,true)
}finally{await reserve(true)}
console.log("PF_COOLDOWN_OK")
stage="setup"
await p.goto("/settings",{waitUntil:"networkidle"})
await click("Set up authenticator")
await p.getByText("Show manual setup key").click()
const key=await p.getByRole("region",{name:"Account security"}).locator("code").innerText()
const validQR=await p.locator('img[alt="Authenticator setup QR code"]').evaluate(img=>img.complete&&img.naturalWidth>0)
assert(validQR)
// Use only the disposable test account's freshly generated enrollment in memory.
let counter=-1
async function enterCode(page){
 let step=Math.floor(Date.now()/30000)
 if(step===counter || Date.now()%30000>25500){
   await new Promise(resolve=>setTimeout(resolve,31000-Date.now()%30000))
   step=Math.floor(Date.now()/30000)
 }
 counter=step
 const bits=Array.from(key.replace(/=+$/,""),letter=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5,"0")).join("")
 const bytes=Buffer.from(bits.match(/.{8}/g).map(v=>parseInt(v,2)))
 const time=Buffer.alloc(8)
 time.writeBigUInt64BE(BigInt(step))
 const digest=crypto.createHmac("sha1",bytes).update(time).digest()
 const pin=(digest.readUInt32BE(digest[19]&15)&0x7fffffff)%1000000
 await page.getByLabel("Authenticator code",{exact:true}).fill(String(pin).padStart(6,"0"))
}
stage="enroll"
await enterCode(p)
await click("Verify and enable")
await p.getByRole("button",{name:"Turn off two-factor authentication"}).waitFor()
console.log("PF_ENROLL_QR_OK")
stage="first-factor"
const firstOnly=createClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
assert(!(await firstOnly.auth.signInWithPassword({email,password})).error)
const denied=await firstOnly.from("profiles").select("user_id")
assert.equal(denied.status,403)
assert.equal(denied.error?.code,"PT403")
console.log("PF_FIRST_FACTOR_DENIED")
stage="challenge"
const second=await b.newPage({viewport:{width:1366,height:900},baseURL:api})
second.setDefaultTimeout(15000)
let seen=0
second.on("framenavigated",f=>{
 if(f!==second.mainFrame()||seen++>12)return
 const u=new URL(f.url())
 console.log("PF_NAV",["/login","/auth/verify","/progress","/settings","/"].includes(u.pathname)?u.pathname:"other",u.origin===api,u.searchParams.has("expired"))
})
second.on("response",r=>{
 const uri=new URL(r.url())
 if(uri.origin===api&&["/progress","/login","/auth/verify","/api/profile"].includes(uri.pathname)&&seen<12)console.log("PF_RESPONSE",uri.pathname,r.status())
})
await second.goto("/login?next=/settings",{waitUntil:"networkidle"})
await second.getByLabel("Email address").fill(email)
await second.getByLabel("Password",{exact:true}).fill(password)
await second.getByRole("button",{name:"Sign in",exact:true}).click()
stage="after-signin"
await second.waitForURL(/\/auth\/verify/)
stage="progress-redirect"
await second.goto("/progress",{waitUntil:"networkidle"})
await second.waitForURL(/\/auth\/verify/)
stage="api-denial"
assert.equal((await second.request.get(api+"/api/profile")).status(),403)
console.log("PF_MFA_ROUTE_GUARD_OK")
stage="verify"
await enterCode(second)
await second.getByRole("button",{name:"Verify code"}).click()
await second.waitForURL(api+"/progress")
assert.equal((await second.request.get(api+"/api/profile")).status(),200)
console.log("PF_VERIFIED_LOGIN_OK")
stage="remove"
await second.goto("/settings",{waitUntil:"networkidle"})
await second.getByRole("button",{name:"Turn off two-factor authentication"}).click()
await enterCode(second)
await second.getByRole("button",{name:"Confirm removal"}).click()
await second.getByRole("button",{name:"Set up authenticator"}).waitFor()
console.log("PF_REMOVAL_OK")
}
main().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,30),"" );process.exitCode=1}).finally(async()=>{
server?.kill();await b?.close().catch(()=>{})
let removed=0
for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(!error)removed++}
console.log("PF_CLEAN",removed,ids.length)
if(removed!==ids.length)process.exitCode=1
})
