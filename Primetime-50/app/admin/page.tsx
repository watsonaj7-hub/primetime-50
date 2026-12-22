import {ArtReview} from "@/components/art-review";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth/require-user";
import { notFound } from "next/navigation";

export default async function AdminPage() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
  if (data?.role !== "admin") notFound();
  return (
    <AppShell>
      <h1 className="text-3xl font-bold">Admin dashboard</h1>
      <ArtReview/>
    </AppShell>
  );
}
