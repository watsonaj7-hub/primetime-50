"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { supabaseConfig } from "@/lib/config/public";
import { Button } from "./ui/button";

const warning = 120_000;
const maxSilence = 10_000;
type Action = "check" | "activity" | "workout";

export function SessionGuard() {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [seconds, setSeconds] = useState<number|null>(null);
  const [hard, setHard] = useState(false);
  const [locked, setLocked] = useState(false);
  const [problem, setProblem] = useState("");
  const [pauseNote, setPauseNote] = useState("");
  const controls = useRef({stay:()=>{}, exit:()=>{}});
  const verify = useRef(()=>{});

  useEffect(()=>{
    if (!supabaseConfig()) return;
    const client = createClient();
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("pf-security") : null;
    let active = false, leaving = false, disposed = false, warned = false;
    let end = 0, absolute = 0, lastSent = 0, lastInput = 0, generation = 0;
    let lastCheck = 0;
    function cover() {
      setLocked(true);
      if (!dialog.current?.open) dialog.current?.showModal();
    }
    function hide() {
      warned=false;
      setSeconds(null);setProblem("");setPauseNote("");setLocked(false);
      dialog.current?.close();
    }
    function safeRedirect(expired=true) {
      // A browser prompt must never be able to keep an expired workout open.
      window.addEventListener("beforeunload",e=>e.stopImmediatePropagation(),{capture:true,once:true});
      window.location.replace(expired ? "/login?expired=1" : "/login");
    }
    async function exit(broadcast=true, expired=true) {
      if (leaving || disposed) return;
      leaving=true;
      cover();
      if (broadcast) channel?.postMessage("logout");
      if (broadcast) {
        const endSession = async()=>{
          if (!expired) await client.rpc("pf_session",{action:"logout"});
          await client.auth.signOut({scope:"local"});
        };
        await Promise.race([endSession().catch(()=>{}),new Promise(r=>setTimeout(r,2200))]);
      }
      safeRedirect(expired);
    }
    function tick() {
      if (!active || leaving || disposed || !end) return;
      const now=Date.now(), left=end-now;
      if (left<=0) {
        cover();
        if (now-lastCheck>3000) void sync("check");
        return;
      }
      if (left<=warning) {
        setSeconds(Math.ceil(left/1000));
        setHard(absolute-end<1000);
        if (!warned) {
          warned=true;
          if (!dialog.current?.open) dialog.current?.showModal();
          window.dispatchEvent(new Event("pf-pause-before-expiry"));
        }
      }
    }
    async function sync(action:Action) {
      if (disposed || leaving) return;
      const request=++generation, now=Date.now();
      lastCheck=now;
      if(action!=="check")lastSent=now;
      try {
        const {data,error,status}=await client.rpc("pf_session",{action}).abortSignal(AbortSignal.timeout(8000));
        if (request!==generation || disposed || leaving) return;
        if(error?.code==="PT403") {
          if (location.pathname!=="/auth/verify") location.replace("/auth/verify");
          else hide();
          return;
        }
        if(status===401 || error?.code==="PT401") return void exit();
        if(error || !data || !Number.isFinite(data.remaining) || !Number.isFinite(data.absolute))throw Error();
        if (data.remaining<=0) return void exit();
        end=now+data.remaining; absolute=now+data.absolute;
        if(action!=="check")channel?.postMessage("check");
        if (end-Date.now()>warning) {
          hide();
          window.dispatchEvent(new Event("pf-session-verified"));
        }
        else { setLocked(false);setProblem(""); }
        tick();
      } catch {
        if(disposed || leaving || request!==generation)return;
        if (!end || Date.now()>=end) {
          cover();
          setProblem("Can’t verify your session. Reconnect and try again.");
        } else if(warned) setProblem("Couldn’t extend your session. Please retry.");
      }
    }
    async function check() {
      if(disposed || leaving)return;
      const {data:{session}}=await client.auth.getSession();
      if(disposed || leaving)return;
      if(!session) {
        if(active)void exit(false);
        return;
      }
      active=true;
      await sync("check");
    }
    function touch() {
      void sync(document.documentElement.dataset.pfWorkout==="active" ? "workout":"activity");
    }
    function interact(e:Event) {
      if(!active || leaving || !e.isTrusted || document.hidden || dialog.current?.open)return;
      if(!end || Date.now()>=end){tick();return;}
      lastInput=Date.now();
      if(lastInput-lastSent>=maxSilence)touch();
    }
    function mode() {
      // Mounting a page or running a timer is never evidence of user activity.
      if(active && !warned && end>Date.now() && Date.now()-lastInput<5000)touch();
    }
    function resume() {
      if(document.hidden)return;
      if(active && end && Date.now()>=end)cover();
      void check();
    }
    function report(event:Event){setPauseNote((event as CustomEvent<string>).detail);}
    const events=["pointerdown","keydown","input","wheel","touchmove"];
    for(const event of events) window.addEventListener(event,interact,{capture:true,passive:true});
    window.addEventListener("pf-workout-mode",mode);
    window.addEventListener("pf-pause-result",report);
    window.addEventListener("pageshow",resume);
    document.addEventListener("visibilitychange",resume);
    if(channel)channel.onmessage=e=>{
      if(!active)return;
      if(e.data==="logout")void exit(false);
      else if(e.data==="check")void sync("check");
    };
    const sub=client.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT" && active && !leaving)void exit(false,false);
      if(event==="SIGNED_IN" && !active)setTimeout(()=>void check(),0);
    });
    controls.current={stay:()=>{if(end>Date.now())touch();else void check();},exit:()=>void exit(true,false)};
    verify.current=()=>void check();
    const timer=setInterval(tick,500);
    return ()=>{
      disposed=true;channel?.close();clearInterval(timer);sub.data.subscription.unsubscribe();
      for(const event of events)window.removeEventListener(event,interact,true);
      window.removeEventListener("pf-workout-mode",mode);
      window.removeEventListener("pf-pause-result",report);
      window.removeEventListener("pageshow",resume);
      document.removeEventListener("visibilitychange",resume);
    };
  },[]);
  useEffect(()=>{verify.current();},[path]);
  return <dialog ref={dialog} aria-labelledby="security-title" onCancel={e=>e.preventDefault()}
    className="m-auto w-[92vw] max-w-md space-y-4 rounded-2xl bg-card p-6 text-card-foreground backdrop:bg-black">
    <h2 id="security-title" className="text-2xl font-bold">{locked?"Session locked":hard?"Sign in again soon":"Are you still there?"}</h2>
    {!locked && seconds!==null && <p>{hard?"The 12-hour session limit is approaching.":"We haven’t seen any activity."} Sign-out in <strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</strong>.</p>}
    {pauseNote && <p role="status">{pauseNote}</p>}
    {problem && <p role="alert">{problem}</p>}
    <div className="flex flex-wrap gap-2">
      {(!hard||locked) && <Button onClick={()=>controls.current.stay()}>{locked?"Check session":"Stay signed in"}</Button>}
      <Button variant="outline" onClick={()=>controls.current.exit()}>Sign out</Button>
    </div>
  </dialog>;
}
