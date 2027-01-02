"use client";
import {useActionState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {logout} from "@/app/actions/auth";
import {initialState} from "@/lib/types/mutation";
import {verifyLogin} from "./action";

export function VerifyForm({factors,next}:{factors:string[];next:string}){
  const [state,action,pending]=useActionState(verifyLogin,initialState);
  const [,cancel]=useActionState(logout,initialState);
  return <>
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next}/>
      {factors.length===1?<input type="hidden" name="factor" value={factors[0]}/>:
        factors.map((id,i)=><label key={id} className="block"><input name="factor" type="radio" value={id} defaultChecked={!i}/> Authenticator {i+1}</label>)}
      <label className="block">Authenticator code
        <Input name="code" type="text" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" maxLength={6}/>
      </label>
      {state.message && <p role="alert">{state.message}</p>}
      <Button disabled={pending || !factors.length}>Verify code</Button>
    </form>
    <form action={cancel}><Button variant="outline">Cancel sign-in</Button></form>
  </>;
}
