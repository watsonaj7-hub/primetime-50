"use client";
import {useCallback, useEffect, useRef, useState} from "react";
import {MonitorSmartphone, ShieldCheck} from "lucide-react";
import {createClient} from "@/lib/supabase/browser";
import {Button} from "@/components/ui/button";
import {deviceTime, type DeviceOverview} from "@/lib/auth/device-types";

export function Devices(){
  const [data,setData]=useState<DeviceOverview>();
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState("");
  const [message,setMessage]=useState("");
  const writing=useRef(false);
  const serial=useRef(0);
  const load=useCallback(async(intent:"list"|"revoke"|"others"="list",target?:string)=>{
    if(writing.current)return;
    const change=intent!=="list";
    if(change){
      const who=intent==="others"?"all other sessions":"this other session";
      if(!window.confirm("Sign out "+who+"? Any unsaved work there may be lost. This session will stay signed in."))return;
      writing.current=true;
      setBusy(true);
      setMessage("");
    }
    const id=++serial.current;
    try{
      const client=createClient();
      const result=await client.rpc("pf_devices",{intent,target});
      if(id!==serial.current)return;
      if(result.error||!result.data?.sessions||!result.data?.history)throw Error();
      setData(result.data);
      setProblem("");
      if(intent==="others"){
        const {error}=await client.auth.signOut({scope:"others"});
        setMessage(error?"Other sessions were blocked in PrimeTime50. Provider sign-out could not be confirmed.":"All other sessions signed out.");
      }else if(intent==="revoke")setMessage("Session signed out of PrimeTime50.");
      if(change)window.dispatchEvent(new Event("pf-device-update"));
    }catch{
      if(id===serial.current){
        setProblem(change?"Couldn’t confirm sign-out. Refresh to check the latest sessions.":"Couldn’t refresh security activity. Please try again.");
      }
    }finally{
      if(change){writing.current=false;setBusy(false);}
    }
  },[]);
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden)void load();};
    void load();
    const timer=setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{serial.current++;clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[load]);
  const sessions=data?.sessions??[];
  return <section id="devices" aria-label="Devices and security" className="panel mt-5 scroll-mt-24 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2><MonitorSmartphone aria-hidden/>Active sessions</h2>
      <Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>Refresh sessions</Button>
    </div>
    <p className="text-sm text-muted-foreground">Each sign-in appears separately. Browser and device labels are approximate. Times are local to this device.</p>
    {problem&&<p role="alert">{problem}</p>}
    {message&&<p role="status">{message}</p>}
    {!data&&!problem&&<p role="status">Checking your sessions…</p>}
    <ul className="divide-y">
      {sessions.map(s=><li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div>
          <p className="font-bold">{s.device} {s.current&&<span className="text-accent">· This session</span>}</p>
          <p className="text-sm">Signed in {deviceTime(s.started)}</p>
          <p className="text-sm text-muted-foreground">Last active {deviceTime(s.last)}</p>
        </div>
        {!s.current&&<Button type="button" variant="outline" disabled={busy}
          aria-label={"Sign out "+s.device+" signed in "+deviceTime(s.started)}
          onClick={()=>void load("revoke",s.id)}>Sign out</Button>}
      </li>)}
    </ul>
    <Button type="button" disabled={busy} onClick={()=>void load("others")}>Sign out all other sessions</Button>
    <p className="text-sm">If you don’t recognise a sign-in, sign out other sessions, change your password and check two-factor authentication.</p>
    <h2><ShieldCheck aria-hidden/>Security history</h2>
    <p className="text-sm text-muted-foreground">Latest 100 events from the past 30 days. Some session endings are recorded when next detected.</p>
    <ol className="max-h-80 divide-y overflow-y-auto">
      {data?.history?.map((e,i)=><li key={i} className="py-3 text-sm">
        <strong>{e.event}</strong> · {e.device}
        <time dateTime={e.at} className="block text-muted-foreground">{deviceTime(e.at)}</time>
      </li>)}
    </ol>
  </section>;
}
