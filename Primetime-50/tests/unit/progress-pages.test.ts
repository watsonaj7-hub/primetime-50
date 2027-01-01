import { beforeEach, expect, it, vi } from "vitest";
import { personalRecord } from "./history-fixture";
import { loadProgress } from "@/app/progress/actions";

const from=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/auth/require-user",()=>({
  requireUser:async()=>({user:{id:"member"},supabase:{from}})
}));
beforeEach(()=>vi.resetAllMocks());
it("requires the signed-in owner before loading history",async()=>{
  await expect(loadProgress("different")).rejects.toThrow("Account changed");
  expect(from).not.toHaveBeenCalled();
});
it("loads a second page using a stable cursor and keeps Home compact",async()=>{
  const base=personalRecord();
  const records=Array.from({length:101},(_,i)=>({...base,id:"73000000-0000-4000-8000-"+String(i+1).padStart(12,"0")}));
  const query={
    select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),in:vi.fn().mockReturnThis(),
    order:vi.fn().mockReturnThis(),limit:vi.fn().mockReturnThis(),gt:vi.fn().mockReturnThis(),
    then:vi.fn().mockImplementationOnce(resolve=>resolve({data:records.slice(0,100)}))
      .mockImplementationOnce(resolve=>resolve({data:records.slice(100)}))
  };
  from.mockReturnValue(query);
  const result=await loadProgress("member",true);
  expect(query.eq).toHaveBeenCalledWith("user_id","member");
  expect(query.eq).toHaveBeenCalledWith("completed",true);
  expect(query.gt).toHaveBeenCalledWith("id",records[99].id);
  expect(result.days).toHaveLength(101);
  expect(result.exercises).toEqual([]);
});
