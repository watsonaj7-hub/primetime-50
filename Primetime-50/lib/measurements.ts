import { z } from "zod";

export const labels = {
  weight_kg:"Weight", waist_cm:"Waist", body_fat_percent:"Body fat",
  chest_cm:"Chest", hips_cm:"Hips", arm_cm:"Upper arm", thigh_cm:"Thigh",
};
export type Key = keyof typeof labels;
export const keys = Object.keys(labels) as Key[];
export type Values = Record<Key,number|null>;
export type Reading = Values & {measured_on:string; updated_at:string};
export const weight = z.number().finite().min(25).max(350);
const length = z.number().finite().positive().max(350).nullable();
export const valuesSchema=z.object({
  weight_kg:weight.nullable(),waist_cm:length,body_fat_percent:z.number().finite().min(0).max(100).nullable(),
  chest_cm:length,hips_cm:length,arm_cm:length,thigh_cm:length,
}).strict().refine(v=>keys.some(k=>v[k]!==null));
export const blank=Object.fromEntries(keys.map(k=>[k,null])) as Values;
export function unit(k:Key,imperial:boolean){
  if(k==="body_fat_percent")return "%";
  return k==="weight_kg"?(imperial?"lb":"kg"):(imperial?"in":"cm");
}
function scale(k:Key,imperial:boolean){
  return !imperial||k==="body_fat_percent"?1:k==="weight_kg"?0.45359237:2.54;
}
export function display(k:Key,n:number,imperial:boolean){
  return Number((n/scale(k,imperial)).toFixed(2));
}
export function metric(k:Key,text:string,imperial:boolean){
  return text.trim()===""?null:Number((Number(text)*scale(k,imperial)).toFixed(4));
}
export function trend(rows:Reading[],k:Key,imperial:boolean){
  return rows.flatMap(r=>r[k]===null?[]:[{id:r.measured_on,date:r.measured_on,kg:display(k,r[k],imperial)}]);
}
export function goalProgress(start:number,current:number,target:number){
  if(start===target)return current===target?100:0;
  return Math.max(0,Math.min(100,Math.round(100*(current-start)/(target-start))));
}
