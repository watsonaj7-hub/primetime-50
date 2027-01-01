const destinations = ["/", "/onboarding", "/builder", "/session", "/settings", "/workout", "/nutrition", "/progress", "/progress?view=body", "/coach", "/library", "/subscription", "/admin"];

// Only carry a single record or catalogue UUID through password and email sign-in.
const recordLink = /^\/(?:progress\?id|workout\?(?:id|catalogue))=[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$/;

export function safeNext(value: unknown, fallback = "/onboarding") {
  if (value === "/app/nutrition") return "/nutrition";
  if (typeof value !== "string") return fallback;
  return destinations.includes(value) || recordLink.test(value) ? value : fallback;
}
