import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { errorResponse, AppError, checkOrigin, readJson } from "@/lib/http/errors";
import { z } from "zod";
import { matchFoods, packaged } from "@/lib/nutrition/catalogue";
import foods from "./usda.json";
const input = z
  .object({ source: z.enum(["common", "packaged", "barcode"]), q: z.string().trim().min(2).max(80) })
  .strict();
const nextAllowed = new Map<string, number>();
const reply = (foods: unknown) =>
  NextResponse.json({ foods }, { headers: { "Cache-Control": "private, no-store" } });
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await requireUser();
    const { source, q } = input.parse(await readJson(request, 1024));
    if (source === "common") return reply(matchFoods(foods, q));
    const barcode = source === "barcode";
    if (barcode && !/^(?:\d{8}|\d{12,14})$/.test(q)) throw new AppError(422, "Check the barcode.");
    if (!barcode && !/^[\p{L}\p{N} .&'’-]+$/u.test(q)) throw new AppError(422, "Use a product name.");
    const now = Date.now();
    if (now < (nextAllowed.get(source) ?? 0)) throw new AppError(429, "Wait a few seconds.");
    nextAllowed.set(source, now + (barcode ? 700 : 6100));
    const url = barcode
      ? "https://world.openfoodfacts.org/api/v2/product/" +
        q +
        ".json?fields=code,product_name,brands,nutriments"
      : "https://search.openfoodfacts.org/search?q=" +
        encodeURIComponent(q) +
        "&page_size=50&fields=code,product_name,brands,nutriments,countries";
    const response = await fetch(url, {
      headers: { "User-Agent": "PrimeTime50/1.0 (https://primetime-50-new.vercel.app)" },
      signal: AbortSignal.timeout(9000),
      redirect: "error",
      cache: "no-store",
    });
    if (response.status === 404) return reply([]);
    if (!response.ok) throw new AppError(response.status === 429 ? 429 : 503, "Product search unavailable.");
    const data = await response.json();
    const rows: unknown[] = barcode ? [data.product] : data.hits;
    const result = rows
      .map(packaged)
      .filter((f) => f !== null)
      .sort((a, b) => Number(!!b.au) - Number(!!a.au));
    return reply(result.slice(0, 16));
  } catch (error) {
    return errorResponse(error);
  }
}
