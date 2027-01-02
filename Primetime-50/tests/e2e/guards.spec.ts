import { test, expect } from "@playwright/test";

test("anonymous users cannot reach protected pages or private profile API", async ({ page, request }) => {
  for (const route of ["/workout", "/nutrition", "/progress", "/coach", "/settings", "/onboarding", "/admin"]) {
    await page.goto(route);
    await expect(page).toHaveURL(new RegExp("/login\\?next="));
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  }
  const result = await request.get("/api/profile");
  expect([401,503]).toContain(result.status());
  expect(await result.text()).not.toContain("health_notes");
});
test("cross-origin writes are refused before any profile changes", async ({ request }) => {
  const response = await request.put("/api/profile", { headers: { Origin: "https://evil.example" }, data: {} });
  expect(response.status()).toBe(403);
});
test("invalid callback redirects remain on the application", async ({ page }) => {
  await page.goto("/auth/callback?next=https://evil.example&code=invalid");
  await expect(page).toHaveURL(/127\.0\.0\.1:3100\/login\?error=callback/);
  await expect(page.getByText("Your sign-in link could not be verified. Please request another link.", { exact: true })).toBeVisible();
});
test("register controls are labelled, and unreviewed guidance stays withheld", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByLabel("Email address", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Confirm password", { exact: true })).toBeVisible();
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Exercise guidance is withheld pending review" })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View reviewed workouts" })).toHaveAttribute("href", "/workout");
});

test("login preserves supported session links and drops unrelated query parameters", async ({ page }) => {
  const id = "16204e21-79ca-4eb8-bf7b-30d65bfda1f4";
  for (const path of ["/workout?id=", "/progress?id=", "/workout?catalogue="]) {
    await page.goto(path + id);
    await expect(page.locator('input[name="next"]')).toHaveValue(path + id);
  }
  await page.goto("/progress?id=" + id + "&extra=1");
  await expect(page.locator('input[name="next"]')).toHaveValue("/progress");
  await page.goto("/app/nutrition");
  await expect(page.locator('input[name="next"]')).toHaveValue("/nutrition");
});

test("mobile library supports mixed training, shortlisting and timed intervals",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto("/library");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await button("HIIT 30").click();
  await page.getByLabel("Search exercises").fill("rowing");
  await expect(page.getByText("1 exercise",{exact:true})).toBeVisible();
  await button("Bookmark Rowing, Stationary").click();
  await button("Clear filters").click();
  await button("Shortlist (1)").click();
  await expect(page.getByText("Rowing, Stationary",{exact:true})).toBeVisible();
  await button("Clear filters").click();
  await page.getByRole("combobox",{name:"Primary muscle"}).selectOption("chest");
  await expect(page.getByText("Dumbbell Bench Press",{exact:true})).toBeVisible();
  await button("Clear filters").click();
  await button("Functional 35").click();
  await page.getByRole("combobox",{name:"Equipment"}).selectOption("Sled");
  await expect(page.getByText("Sled Push",{exact:true})).toBeVisible();
  await page.getByText("Interval timer · work and rest").click();
  await expect(button("Start timer")).toBeDisabled();
  for(const label of ["Work (sec)","Rest (sec)","Rounds"]) await page.getByLabel(label).fill("2");
  await button("Start timer").click();
  await button("Pause").click();
  await button("Resume").click();
  await expect(page.getByText("Rest · Round 1 of 2")).toBeVisible();
  await expect(page.getByText("Complete",{exact:true})).toBeVisible();
  await button("Reset").click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("mobile builder creates a mixed draft, swaps, downloads and clears stale choices",async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto("/builder");
 const button=(name:string)=>page.getByRole("button",{name,exact:true});
 await expect(button("Hybrid")).toHaveAttribute("aria-pressed","true");
 await button("Bodyweight").click();
 await button("Build my week").click();
 await expect(page.locator("form").getByRole("alert")).toContainText("No Strength");
 await button("Bodyweight").click();
 await button("Dumbbells").click();
 await page.getByLabel("Minutes per session").fill("29");
 await page.getByRole("combobox",{name:"Days per week"}).selectOption("2");
 await button("Build my week").click();
 await expect(page.getByText(/58 min per week/)).toBeVisible();
 const first=page.getByRole("searchbox",{name:"Monday movement 1",exact:true});
 await first.fill("curl hamm");
 await page.getByRole("button",{name:/^Hammer Curls /}).click();
 const file=page.waitForEvent("download");
 await button("Download draft").click();
 const draft=await file;
 expect(draft.suggestedFilename()).toBe("PrimeFit-Hybrid-week.txt");
 const content=await (await import("node:fs/promises")).readFile(await draft.path(),"utf8");
 expect(content).toContain("Hammer Curls");
 expect(content).toContain("Thursday");
 const log=page.getByRole("link",{name:/Open workout log/});
 await expect(log).toHaveAttribute("href","/session");
 await expect(log).toHaveAttribute("target","_blank");
 await expect(page.getByText("Example target")).toHaveCount(6);
 expect(content).toContain("Hammer Curls | Dumbbells | Example: 3 sets × 8 reps");
 expect(content).toContain("20 sec work + 40 sec recovery");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
 await button("Functional").click();
 await expect(first).toHaveCount(0);
 await button("Build my week").click();
 await expect(first).toBeVisible();
});

test("mobile personal session records actuals, auto-rest, undo and recovery export",async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto("/session");
 const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
 const search=page.getByRole("searchbox",{name:"Exercise name"});
 await search.fill("barb cur");
 await search.press("ArrowDown");
 await page.keyboard.press("Enter");
 await expect(page.getByRole("list",{name:"Workout order"})).toContainText("Barbell Curl");
 await page.getByLabel(/Automatic rest/).fill("60");
 await click("Start session");
 async function record(){
   await page.getByLabel("Barbell Curl set 1 reps").fill("8");
   await page.getByLabel("Barbell Curl set 1 kg").fill("12.5");
   await page.getByRole("checkbox",{name:"Barbell Curl set 1"}).click();
 }
 await expect(page.getByLabel("RPE")).toHaveCount(0);
 await page.getByLabel("Barbell Curl · optional note").fill("Grip");
 await record();
 await expect(page.getByRole("timer",{name:"Rest remaining"})).toHaveText(/0[01]:(00|5[0-9])/);
 await click("Skip");await click("Undo last set");await record();
 await click("Finish session");
 await expect(page.getByText("Barbell Curl · Set 1")).toBeVisible();
 await click("Fresh");
 const download=page.waitForEvent("download");await click("Download session notes");
 const content=await (await import("node:fs/promises")).readFile(await (await download).path(),"utf8");
 expect(content).toContain("8 reps · 12.5 kg");
 expect(content).toContain("Recovery check-in: Fresh");
 expect(content).toContain("Barbell Curl · Grip");
 expect(content).not.toContain("RPE");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("Home navigation and theme persist on mobile and desktop",async({page})=>{
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:812});
    await page.goto("/");
    const toggle=(name:string)=>page.getByRole("button",{name});
    await toggle("Switch to light mode").click();
    await expect(page.locator("html")).toHaveClass("light");
    await page.reload();
    await expect(toggle("Switch to dark mode")).toBeVisible();
    await expect(page.getByRole("navigation",{name:"Main"}).getByRole("link")).toHaveCount(5);
    await page.getByRole("link",{name:"Start workout"}).click();
    await expect(page).toHaveURL("/session");
    await toggle("Switch to dark mode").click();
    await expect(page.locator("html")).not.toHaveClass("light");
    await page.getByRole("navigation").getByRole("link",{name:"Home"}).click();
    await expect(page).toHaveURL("/");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
test("Daily check-ins require sign-in and same-origin writes",async({request})=>{
  expect([401,503]).toContain((await request.get("/api/readiness")).status());
  for(const method of ["PUT","DELETE"]){
    expect((await request.fetch("/api/readiness",{method,headers:{Origin:"https://example.com"}})).status()).toBe(403);
  }
});

test("password recovery is reachable, rejects direct entry and strips invalid links",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto("/login");
  await page.getByRole("link",{name:"Forgot password?"}).click();
  await expect(page).toHaveURL("/forgot-password");
  await expect(page.getByRole("button",{name:"Send reset link"})).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveAttribute("type","email");
  for (const path of ["/reset-password","/auth/recover?error=access_denied&error_code=otp_expired","/auth/recover?type=signup&token_hash=invalid&next=//example.org"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/forgot-password?error=expired");
    await expect(page.locator("main [role=alert]")).toContainText("already used");
    await expect(page.locator('input[type=password]')).toHaveCount(0);
  }
  await page.getByRole("link",{name:"Back to sign in"}).click();
  await expect(page).toHaveURL("/login");
});

test("mobile builder respects custom days, focus and movement exclusions",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto("/builder");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await button("Dumbbells").click();
  await page.getByLabel("Hybrid focus").selectOption("Strength");
  await button("Monday").click();
  await button("Build my week").click();
  await expect(page.locator("form [role=alert]")).toContainText("3 different training days");
  await button("Sunday").click();
  await page.getByText("Movement preferences",{exact:false}).click();
  await page.getByLabel("Search exercises to exclude").fill("pushu");
  await page.getByLabel("Pushups",{exact:true}).check();
  await button("Build my week").click();
  await expect(page.getByLabel("Sunday movement 1",{exact:true})).toBeVisible();
  await expect(page.getByLabel("Monday movement 1",{exact:true})).toHaveCount(0);
  await button("Remix").click();
  const swap = page.getByLabel("Sunday movement 1",{exact:true});
  await swap.fill("pushups");
  await expect(page.getByText("No matching exercises. Try another name.")).toBeVisible();
  await swap.fill("barbell");
  await expect(page.getByText("No matching exercises. Try another name.")).toBeVisible();
  await swap.press("Escape");
  await expect(swap).toHaveValue("");
  await expect(page.getByText("Strength · 45 min")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("planned mobile workout keeps swapped movements, logs actuals and returns to the same week",async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto("/builder");
 const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
 await click("Dumbbells");
 await click("Build my week");
 const first=page.getByRole("searchbox",{name:"Monday movement 1",exact:true});
 await first.fill("curl hamm");
 await page.getByRole("button",{name:/^Hammer Curls /}).click();
 const start=page.locator("#start-0");
 await start.click();
 await expect(page.getByRole("heading",{name:"Monday workout"})).toBeVisible();
 const rest=page.getByRole("timer",{name:"Rest remaining"});
 const elapsed=page.getByRole("timer",{name:"Session elapsed"});
 const group=page.getByRole("region",{name:"Hammer Curls"});
 await expect(group.getByRole("checkbox")).toHaveCount(3);
 await expect(page.getByRole("checkbox")).toHaveCount(11);
 await expect(group.getByLabel("Rest (sec)")).toHaveValue("90");
 const tick=group.getByRole("checkbox",{name:"Hammer Curls set 2"});
 await tick.click();
 await expect(tick).not.toBeChecked();
 await expect(rest).toHaveText("00:00");
 for(const [label,n] of [["reps","7"],["kg","12"]])await page.getByLabel("Hammer Curls set 2 "+label).fill(n);
 await tick.click();
 await expect(tick).toBeChecked();
 await expect(tick).toHaveClass(/bg-green-500/);
 await click("Pause session");
 await expect(page.getByRole("timer")).toHaveCount(0);
 await click("Resume session");
 await expect(tick).toBeChecked();
 await expect(page.getByLabel("Hammer Curls set 2 kg")).toHaveValue("12");
 await expect(rest).toHaveText(/01:2[78]/);
 await expect(elapsed).not.toHaveText("00:00");
 await tick.click();
 await page.getByLabel("Hammer Curls set 2 kg").fill("13");
 await tick.click();
 await expect(rest).toHaveText(/01:(30|29)/);
 await expect(page.getByRole("timer")).toHaveCount(2);
 await click("Skip");
 await expect(rest).toHaveText("00:00");
 const round=page.getByRole("checkbox",{name:/round 1$/}).last();
 await round.click();
 await expect(rest).toHaveText(/00:(40|39)/);
 await expect(round).toBeChecked();
 await expect(rest).toBeInViewport();
 await expect(elapsed).toBeInViewport();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
 page.once("dialog",d=>d.accept());
 await click("Finish session");
 const download=page.waitForEvent("download");
 await click("Download session notes");
 const text=await (await import("node:fs/promises")).readFile(await (await download).path(),"utf8");
 expect(text).toContain("Hammer Curls #2 · 7 reps · 13 kg");
 expect(text).toContain("Round 1 complete");
 page.once("dialog",d=>d.accept());
 await click("Back to my week");
 await expect(page.getByRole("group",{name:"Monday movement 1 search",exact:true}).getByText("Hammer Curls",{exact:true})).toBeVisible();
});

test("extra exercises stay in the current workout and cancellation requires confirmation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/builder");
  const click = (name: string) => page.getByRole("button", {name, exact: true}).click();
  await click("Dumbbells");
  await click("Build my week");
  const start = page.locator("#start-0");
  await start.click();
  const rows = page.getByRole("checkbox");
  await expect(rows).toHaveCount(11);
  await click("Add exercise");
  const search = page.getByRole("searchbox", { name: "Search exercises" });
  await expect(search).toBeFocused();
  await search.fill("barbell cur");
  await page.getByRole("dialog").getByRole("button", {name: /^Barbell Curl /}).first().click();
  await expect(rows).toHaveCount(14);
  const added = page.getByRole("region", {name: "Barbell Curl", exact: true});
  await expect(added.getByRole("checkbox")).toHaveCount(3);
  await click("Add exercise");
  await search.fill("barbell cur");
  await expect(page.getByRole("dialog").getByRole("button", {name: /Barbell Curl Already in session/})).toBeDisabled();
  await click("Close");
  page.once("dialog", dialog => dialog.dismiss());
  await click("Cancel session");
  await expect(added).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await click("Cancel session");
  await start.click();
  await expect(rows).toHaveCount(11);
  await expect(added).toHaveCount(0);
});

for (const width of [375, 1366]) {
  test("manual workout from scratch at " + width, async ({ page }) => {
    await page.setViewportSize({width, height: 812});
    await page.goto("/session");
    const click = (name: string) => page.getByRole("button", {name, exact: true}).click();
    const add = async (name: string) => {
      await page.getByLabel("Exercise name", {exact:true}).fill(name);
      await click("Add");
    };
    await add("My row");
    await add(" my  ROW ");
    await expect(page.getByText(/Already in this workout/)).toBeVisible();
    await add("My press");
    await add("Extra lift");
    await click("Remove Extra lift");
    await click("Move My press up");
    await expect(page.getByRole("list", {name:"Workout order"}).locator("li").first()).toContainText("My press");
    await click("Start session");
    const cards = page.locator("#manual-cards section");
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toHaveAccessibleName("My press");
    await expect(cards.last()).toHaveAccessibleName("My row");
    await expect(page.getByRole("checkbox")).toHaveCount(6);
    await expect(page.getByRole("button",{name:"Log set"})).toHaveCount(0);
    const tick = (label:string) => page.getByRole("checkbox",{name:label,exact:true});
    const log = async (label:string,reps: string, kg: string) => {
      await page.getByLabel(label+" reps").fill(reps);
      await page.getByLabel(label+" kg").fill(kg);
      await tick(label).click();
      await expect(tick(label)).toBeChecked();
      await expect(tick(label)).toHaveClass(/bg-green-500/);
    };
    await tick("My press set 1").click();
    await expect(tick("My press set 1")).not.toBeChecked();
    await log("My press set 2","6","14");
    await log("My row set 1","10","0");
    await page.getByLabel("My press set 1 reps").fill("8");
    await click("Pause session");
    await click("Resume session");
    await expect(tick("My press set 2")).toBeChecked();
    await expect(page.getByLabel("My press set 1 reps")).toHaveValue("8");
    await tick("My press set 2").click();
    await log("My press set 2","6","15");
    await log("My press set 1","8","12.5");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await click("Finish session");
    await expect(page.getByText("My press · Set 2", {exact:true})).toBeVisible();
    await expect(page.getByText("My row · Set 1", {exact:true})).toBeVisible();
    await expect(page.getByText("6 reps · 15 kg", {exact:true})).toBeVisible();
  });
}
