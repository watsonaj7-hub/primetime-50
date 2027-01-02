import type { User } from "@supabase/supabase-js";
export function authenticators(user: Pick<User,"factors">) {
  return user.factors?.filter(f=>f.factor_type==="totp" && f.status==="verified") ?? [];
}
