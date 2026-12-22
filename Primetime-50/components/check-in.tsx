"use client";
import { useEffect, useState } from "react";
import { BatteryMedium, Check, HeartPulse, Moon, Waves, Zap } from "lucide-react";
import { answers, choices, dayKey, type Answers } from "@/lib/dashboard";
import { Button } from "@/components/ui/button";

const rows = [
  ["sleep","Sleep",Moon],["energy","Energy",Zap],["soreness","Soreness",Waves],["discomfort","Discomfort",HeartPulse]
] as const;

export function CheckIn({owner,day}:{owner:string;day:string}) {
  const url = "/api/readiness?"+new URLSearchParams({owner,day});
  const [state,setState]=useState<"loading"|"failed"|"editing"|"saving"|"saved">("loading");
  const [values,setValues]=useState<Partial<Answers>>({});
  const [error,setError]=useState("");
  const [reload,retry]=useState(0);
  const [confirm,setConfirm]=useState(false);
  useEffect(()=>{
    let current=true;
    fetch(url,{cache:"no-store"}).then(async res=>{
      if(!res.ok)throw Error();
      const {entry}=await res.json();
      const data=entry?answers.parse(entry):{};
      if(current){setValues(data);setState(entry?"saved":"editing")}
    }).catch(()=>{if(current)setState("failed")});
    return ()=>{current=false};
  },[url,reload]);
  async function save(remove=false){
    if(dayKey(new Date())!==day){setError("The date changed. Reload to check in for today.");return}
    const parsed=answers.safeParse(values);
    if(!remove&&!parsed.success){setError("Choose an answer in each row.");return}
    setState("saving");setError("");
    try{
      const result=await fetch(url,{method:remove?"DELETE":"PUT",headers:{"Content-Type":"application/json"},body:remove?undefined:JSON.stringify(parsed.data)});
      if(!result.ok || !(await result.json()).ok)throw Error();
      if(remove)setValues({});
      setState(remove?"editing":"saved");setConfirm(false);
    }catch{setError("Couldn’t update your check-in. Please try again.");setState(remove?"saved":"editing")}
  }
  return <section className="panel checkin">
    <h2><BatteryMedium/>Daily check-in</h2>
    {state==="loading"?<p role="status">Loading check-in…</p>:state==="failed"?
      <p role="alert">Check-in unavailable. <button className="underline" onClick={()=>{setState("loading");retry(n=>n+1)}}>Try again</button></p>:
      state==="saved"?<>
        <p className="flex gap-2 font-bold text-accent" role="status"><Check/>Saved for today</p>
        {rows.map(([k,label,Icon])=><div key={k} className="flex justify-between border-b pb-2"><span className="flex items-center gap-2"><Icon size={18}/>{label}</span><b>{k==="discomfort"?values[k]?"Yes":"No":values[k]}</b></div>)}
        <div className="flex flex-wrap gap-3">{confirm?<><Button onClick={()=>save(true)}>Confirm deletion</Button><Button variant="outline" onClick={()=>setConfirm(false)}>Cancel</Button></>:<><Button variant="outline" onClick={()=>{setState("editing");setError("")}}>Edit check-in</Button><Button variant="ghost" onClick={()=>setConfirm(true)}>Delete</Button></>}</div>
      </>:<form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}>
        {rows.map(([k,label,Icon])=><div key={k} className="answer-row" role="group" aria-label={label}>
          <span><Icon size={17}/>{label}</span>
          <div>{(k==="discomfort"?["No","Yes"]:choices[k]).map(text=>{
            const value=k==="discomfort"?text==="Yes":text;
            return <button type="button" key={text} disabled={state==="saving"} aria-pressed={values[k]===value}
              onClick={()=>setValues(old=>({...old,[k]:value}))}>{text}</button>;
          })}</div>
        </div>)}
        <Button className="w-full" disabled={state==="saving"}>{state==="saving"?"Saving…":"Save check-in"}</Button>
      </form>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    <p className="text-sm text-muted-foreground">Private to your account. This records how you feel and doesn’t assess whether it’s safe to train.</p>
  </section>;
}
