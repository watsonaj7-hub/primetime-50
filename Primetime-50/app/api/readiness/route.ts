import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { answers } from "@/lib/dashboard";
import { AppError, checkOrigin, errorResponse, readJson } from "@/lib/http/errors";

const headers = { "Cache-Control": "private, no-store" };
const day = z.string().date();
async function handle(request: Request) {
  try {
    const writing = request.method !== "GET";
    if (writing) checkOrigin(request);
    const { user, supabase } = await requireUser();
    const params = new URL(request.url).searchParams;
    if (user.id !== params.get("owner")) throw new AppError(409,"Account changed. Reload this page.");
    const logged_on = day.parse(params.get("day"));
    const table = supabase.from("daily_readiness");
    const key = { user_id: user.id, logged_on };
    if (writing) {
      const result = request.method === "DELETE" ? await table.delete().match(key)
        : await table.upsert({...key, ...answers.parse(await readJson(request,1024))});
      if (result.error) throw new AppError(503,"Check-in could not be updated.");
      return Response.json({ok:true},{headers});
    }
    const {data,error} = await table.select("sleep,energy,soreness,discomfort").match(key).maybeSingle();
    if (error) throw new AppError(503,"Check-in could not be loaded.");
    return Response.json({entry:data},{headers});
  } catch(error) { return errorResponse(error); }
}
export {handle as GET, handle as PUT, handle as DELETE};
