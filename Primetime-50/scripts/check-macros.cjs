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
stage="nutrition"
await p.goto("/nutrition",{waitUntil:"networkidle"})
await click("Set daily goals")
await p.getByLabel("Calories (kcal)",{exact:true}).fill("2100")
await p.getByLabel("Water (mL)",{exact:true}).fill("2000")
await click("Save goals")
await p.getByText("Daily goals saved.").waitFor()
stage="water"
await click("+ 250 mL")
await p.getByText("250 mL water").waitFor()
stage="meal"
await click("Add meal")
await click("Breakfast")
await p.getByLabel("Find food").fill("chicken breast")
await click("Search foods")
await p.getByRole("button",{name:/chicken.*breast/i}).first().click()
await p.getByLabel("Serving (g)",{exact:true}).fill("150")
await click("Add ingredient")
await p.getByLabel("Meal description").fill("Preview breakfast")
await click("Save to favourites")
await p.getByText(/Saved to favourites/).waitFor()
await click("Save meal")
await p.getByRole("heading",{name:"Preview breakfast"}).waitFor()
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
console.log("PF_MOBILE_MEAL_WATER_GOALS_OK")
stage="privacy"
for(const table of ["nutrition_cards","nutrition_entries"]){
 const own=await a.from(table).select("*")
 assert.equal(own.data.length,2)
 const hidden=await other.from(table).select("*").eq("user_id",ids[0])
 assert.deepEqual(hidden.data,[])
}
assert.equal((await other.from("nutrition_cards").insert({user_id:ids[0],slot:"goals",details:{}})).error?.code,"42501")
console.log("PF_NUTRITION_PRIVATE_OK")
stage="calculate"
const stored=async()=> (await a.from("nutrition_cards").select("details,basis").eq("slot","goals").single()).data
await click("Calculate my macros")
await p.getByText(/82 kg · Profile/).waitFor()
await expect(p.getByRole("button",{name:"Apply recommended targets"})).toBeDisabled()
await click("Keep current targets")
assert.deepEqual((await stored()).details,{water:2000,kcal:2100})
await click("Calculate my macros")
await p.getByRole("checkbox",{name:/reviewed the estimate/}).check()
await click("Apply recommended targets")
await p.getByText(/Targets applied/).waitFor()
const initial=await stored()
assert(initial.basis&&initial.details.protein&&initial.details.kcal!==2100&&initial.details.water===2000)
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
console.log("PF_APPLY_WATER_OK")
stage="weekly"
await click("Weekly")
await p.getByText(/1 of 7 days with meals/).waitFor()
await p.getByText("250 / 14000 mL",{exact:true}).waitFor()
await p.getByText("13750 mL left this week",{exact:true}).waitFor()
const date=await p.locator("#nutrition-day").inputValue()
const zone=await p.locator("#nutrition-zone").inputValue()
const hidden=await other.rpc("nutrition_week",{start_day:date,zone_name:zone})
assert.deepEqual(hidden.data,[])
await click("Previous week")
await p.getByText(/0 of 7 days with meals/).waitFor()
await click("Next week")
await p.getByText(/1 of 7 days with meals/).waitFor()
console.log("PF_WEEK_ISOLATION_OK")
stage="weight"
assert(!(await a.from("body_metrics").insert({user_id:ids[0],measured_on:date,weight_kg:80})).error)
await p.reload({waitUntil:"networkidle"})
await click("Recalculate macros")
await p.getByText(/80 kg · Progress/).waitFor()
assert.deepEqual(await stored(),initial)
await p.getByRole("checkbox",{name:/reviewed the estimate/}).check()
await click("Customise my targets")
await p.getByLabel("Calories (kcal)",{exact:true}).fill("2250")
await click("Save goals")
await p.getByText("Daily goals saved.").waitFor()
assert.equal((await stored()).details.kcal,2250)
console.log("PF_WEIGHT_REVIEW_CUSTOM_OK")
stage="home"
await p.setViewportSize({width:1366,height:900})
await p.goto("/",{waitUntil:"networkidle"})
await expect(p.getByRole("progressbar",{name:"Calories"})).toHaveAttribute("aria-valuemax","2250")
console.log("PF_NUT_HOME_OK")
}
main().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,30),String(e.message).match(/lib[\w.-]+\.so[\d.]*/)?.[0]||"",String(e.message).match(/waiting for [^\n]{1,80}/)?.[0]||"");process.exitCode=1}).finally(async()=>{
server?.kill();await b?.close().catch(()=>{})
let removed=0
for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(!error)removed++}
console.log("PF_CLEAN",removed,ids.length)
if(removed!==ids.length)process.exitCode=1
})
