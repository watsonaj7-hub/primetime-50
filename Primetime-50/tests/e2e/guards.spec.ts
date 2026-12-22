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
