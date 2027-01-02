"use client";
import { passwordHelp } from "@/lib/auth/password-policy";
import { useActionState, useState } from "react";
import Link from "next/link";
import { requestReset, setPassword } from "@/app/actions/password";
import { initialState } from "@/lib/types/mutation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MutationStatus } from "@/components/shared/mutation-status";

export function PasswordForm({mode, needsCode=false}:{needsCode?:boolean; mode:"request"|"reset"|"change"}) {
  const [state,action,pending] = useActionState(mode==="request"?requestReset:setPassword.bind(null,mode),initialState);
  const [email,setEmail] = useState("");
  return <form action={action} aria-busy={pending} className="space-y-4">
    {mode==="request"?<label className="block space-y-2"><span>Email address</span>
      <Input name="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254}/>
    </label>:<>
      {mode==="change"&&<label className="block space-y-2"><span>Current password</span>
        <Input name="current" type="password" autoComplete="current-password" required maxLength={128}/>
      </label>}
      <label className="block space-y-2"><span>New password</span>
        <Input name="password" type="password" autoComplete="new-password" required minLength={15} maxLength={128} aria-describedby="password-length"/>
      </label>
      <p id="password-length" className="text-sm text-muted-foreground">{passwordHelp} You’ll sign in again after saving.</p>
      <label className="block space-y-2"><span>Confirm new password</span>
        <Input name="confirmation" type="password" autoComplete="new-password" required minLength={15} maxLength={128}/>
      </label>
    </>}
    {needsCode && <label className="block space-y-2"><span>Authenticator code</span>
      <Input name="code" autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}" maxLength={6}/>
    </label>}
    <Button type="submit" className="w-full" disabled={pending}>{pending?"Please wait…":mode==="request"?state.status==="success"?"Send another link":"Send reset link":mode==="change"?"Change password":"Save new password"}</Button>
    <MutationStatus state={state}/>
    {mode!=="request"&&<Link className="block text-center font-semibold text-accent" href="/forgot-password">{mode==="reset"?"Request a new link":"Forgot password?"}</Link>}
  </form>;
}
