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
await fill("display_name","Preview Member");await fill("date_of_birth","1965-04-12");await fill("height_cm","175");await fill("weight_kg","82");await click("Continue")
await choose("fitness_level","beginner");await choose("primary_goal","strength");await choose("training_location","home");await fill("training_days_per_week","3");await fill("preferred_session_minutes","45");await click("Continue")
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
stage="copy"
await click("Previous day")
await click("Add meal")
await p.getByText("Favourites & recent meals").click()
await click("★ Preview breakfast")
await click("Save meal")
await p.getByRole("heading",{name:"Preview breakfast"}).waitFor()
await click("Copy to today")
await p.getByLabel("Meal description").fill("Copied lunch")
await click("Lunch")
await click("Save meal")
await click("Next day")
await p.getByRole("heading",{name:"Copied lunch"}).waitFor()
console.log("PF_REUSE_COPY_OK")
stage="packaged"
await click("Add meal")
await click("Packaged")
await p.getByLabel("Find food").fill("weet-bix")
await click("Search foods")
const packaged=await p.getByRole("button",{name:/weet.bix/i}).first().waitFor().then(()=>true,()=>false)
console.log("PF_PACKAGED",packaged)
await click("Barcode")
stage="camera"
// Feed a synthetic EAN-13 through a local video stream. No physical camera access.
await p.evaluate(()=>{
 const canvas=document.createElement("canvas")
 canvas.width=600;canvas.height=300
 const ctx=canvas.getContext("2d")
 const L=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"]
 const invert=s=>s.replace(/[01]/g,c=>c==="0"?"1":"0")
 const bits="101"+Array.from("017620",(d,i)=>"LLGGGL"[i]==="L"?L[d]:invert(L[d]).split("").reverse().join("")).join("")+"01010"+Array.from("422003",d=>invert(L[d])).join("")+"101"
 navigator.mediaDevices.getUserMedia=async()=>{
  const stream=canvas.captureStream(10)
  const timer=setInterval(()=>{
   ctx.fillStyle="white";ctx.fillRect(0,0,600,300);ctx.fillStyle="black"
   Array.from(bits,(v,i)=>{if(v==="1")ctx.fillRect(60+i*5,20,5,260)})
   if(!stream.active)clearInterval(timer)
  },100)
  return stream
 }
})
await click("Scan barcode")
await expect(p.getByLabel("Find food")).toHaveValue("3017620422003")
console.log("PF_CAMERA_EAN13_OK")
const barcode=await p.getByRole("button",{name:/3017620422003/}).first().waitFor().then(()=>true,()=>false)
console.log("PF_BARCODE",barcode)
await click("Discard unsaved changes")
stage="home"
await p.setViewportSize({width:1366,height:900})
await p.goto("/",{waitUntil:"networkidle"})
await p.getByRole("heading",{name:"Nutrition today"}).waitFor()
await expect(p.getByRole("progressbar",{name:"Calories"})).toHaveAttribute("aria-valuemax","2100")
console.log("PF_NUT_HOME_OK")
}
main().catch(e=>{console.log("PF_STOP",stage,String(e.code||e.name).slice(0,30),String(e.message).match(/lib[\w.-]+\.so[\d.]*/)?.[0]||"",String(e.message).match(/waiting for [^\n]{1,80}/)?.[0]||"");process.exitCode=1}).finally(async()=>{
server?.kill();await b?.close().catch(()=>{})
let removed=0
for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(!error)removed++}
console.log("PF_CLEAN",removed,ids.length)
if(removed!==ids.length)process.exitCode=1
})
