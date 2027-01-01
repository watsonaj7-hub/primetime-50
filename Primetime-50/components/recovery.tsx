"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { readNotes, saveNotes } from "@/app/session/notes";
import type { RecoveryNote } from "@/lib/db/database.types";

export function usePreviousNotes(owner?: string) {
  const [result, setResult] = useState<{owner:string; rows:RecoveryNote[] | null}>();
  useEffect(() => {
    if (!owner) return;
    let active = true;
    readNotes(owner).catch(() => null).then(rows => {
      if (active) setResult({owner,rows});
    });
    return () => { active = false; };
  }, [owner]);
  return owner && result?.owner === owner ? result.rows : undefined;
}

export function PreviousNote({ notes, name }: { notes?: RecoveryNote[] | null; name: string }) {
  const row = notes?.find(r => r.exercise_name === name);
  if (!row) return null;
  return <aside className="space-y-1 rounded-lg border-l-4 border-primary bg-muted p-3 text-sm [overflow-wrap:anywhere]">
    <p className="font-bold">Last saved note · {new Date(row.created_at).toLocaleDateString("en-AU",{day:"numeric",month:"short",year:"numeric"})}</p>
    {row.exercise_note && <p className="whitespace-pre-wrap">{row.exercise_note}</p>}
    {row.session_note && <p className="whitespace-pre-wrap">Session · {row.session_note}</p>}
    {row.feeling && <p>Recovery · {row.feeling}</p>}
  </aside>;
}

export function useExerciseNotes() {
  const [values, setValues] = useState<Record<string,string>>({});
  function field(name: string, disabled = false) {
    return <label className="block text-sm font-semibold">{name} · optional note
      <textarea rows={2} maxLength={600} disabled={disabled}
        className="mt-1 block w-full rounded-lg border bg-background p-2 text-base font-normal"
        value={values[name] ?? ""} placeholder="e.g. Try a narrower grip next time"
        onChange={e => setValues({...values, [name]: e.target.value})} />
    </label>;
  }
  return { values, setValues, field, dirty: Object.values(values).some(value => value.trim()) };
}

export function Recovery({ initialNotes = {}, summary, owner, session, names, reopen=false, onDirty }: {
  initialNotes?: Record<string,string>; summary:string; owner?:string; session:string; names:string[]; reopen?:boolean; onDirty?:(dirty:boolean)=>void;
}) {
  const router = useRouter();
  const exercises = [...new Set(names)];
  const [feel, setFeel] = useState("");
  const [note, setNote] = useState("");
  const [specific, setSpecific] = useState(initialNotes);
  const [state,setState] = useState<"loading"|"unavailable"|"idle"|"saving"|"saved"|"failed">(reopen && owner?"loading":"idle");
  const [dirty,setDirty] = useState(() => exercises.some(name => initialNotes[name]?.trim()));
  useEffect(()=>{
    if (!reopen || !owner) return;
    let active=true;
    readNotes(owner,session).catch(()=>null).then(rows=>{
      if(!active)return;
      if(!rows){setState("unavailable");return;}
      setFeel(rows[0]?.feeling??"");
      setNote(rows[0]?.session_note??"");
      setSpecific(Object.fromEntries(rows.map(r=>[r.exercise_name,r.exercise_note])));
      setState(rows.length?"saved":"idle");
    });
    return ()=>{active=false};
  },[owner,session,reopen]);
  useEffect(()=>{
    onDirty?.(dirty);
    if(!dirty)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,onDirty]);
  function change(){setState("idle");setDirty(true);}
  const payload = {session,feeling:feel as ""|"Fresh"|"Tired"|"Exhausted",text:note,exercises:exercises.map(name=>({name,text:specific[name]??""}))};
  const filled = !!(feel || note.trim() || payload.exercises.some(e=>e.text.trim()));
  async function save(){
    if(!owner||!filled||state==="saving")return;
    setState("saving");
    const ok=await saveNotes(owner,payload).catch(()=>false);
    if (!ok) {
      setState("failed");
      return;
    }
    setDirty(false);
    setState("saved");
    router.replace("/");
  }
  function download() {
    const lines = [summary,"Recovery check-in: "+(feel||"Skipped"),note,
      ...payload.exercises.filter(e=>e.text.trim()).map(e=>e.name+" · "+e.text)];
    const blob = new Blob([lines.join("\n")], {type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "PrimeFit-session.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    if(!owner)setDirty(false);
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-xl font-bold">Recovery check-in</h2>
      <fieldset className="min-w-0 space-y-3" disabled={["saving","loading","unavailable"].includes(state)}>
      <legend>How do you feel after this session?</legend>
      <div className="flex flex-wrap gap-2">
        {["Fresh", "Tired", "Exhausted"].map(v => (
          <Button type="button" key={v} aria-pressed={feel===v} variant={feel===v?"default":"outline"}
            onClick={()=>{change();setFeel(feel===v?"":v)}}>{v}</Button>
        ))}
      </div>
      <label className="block font-semibold">Notes for next time
        <textarea className="mt-1 block w-full rounded-lg border bg-background p-3 font-normal" maxLength={600} value={note}
          onChange={e=>{change();setNote(e.target.value)}}/>
      </label>
      <p className="text-sm">{owner?"Your session note and recovery rating will appear with each exercise you logged. Saving returns you to Home. Download a copy first if you want one.":"Guest notes are download only. Sign in before your next workout to save notes."}</p>
      {!reopen && payload.exercises.filter(e => e.text.trim()).map(e =>
        <p key={e.name} className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"><strong>{e.name}</strong> · {e.text}</p>
      )}
      {reopen && exercises.map(name=><label key={name} className="block text-sm font-semibold">{name} · optional note
        <textarea rows={2} maxLength={600} className="mt-1 block w-full rounded-lg border bg-background p-2 text-base font-normal" value={specific[name]??""}
          onChange={e=>{change();setSpecific({...specific,[name]:e.target.value})}}/>
      </label>)}
      {owner&&<Button type="button" onClick={save} disabled={!filled||!exercises.length||state==="saved"}>
        {state==="saving"?"Saving…":state==="saved"?"Saved ✓":state==="failed"?"Retry save":"Save notes"}
      </Button>}
      </fieldset>
      <p role="status" className="text-sm">{state==="saved"?"Notes saved to your account.":state==="failed"?"Save not confirmed. Keep this page open and retry.":state==="loading"?"Loading notes…":state==="unavailable"?"Couldn’t load existing notes. Reload before editing.":""}</p>
      <Button type="button" variant="outline" onClick={download}>Download session notes</Button>
    </section>
  );
}
