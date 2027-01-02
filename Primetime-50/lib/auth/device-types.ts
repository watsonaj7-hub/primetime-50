export type DeviceNotice = {id:string;device:string;at:string};
export type DeviceSession = {id:string;device:string;current:boolean;started:string;last:string};
export type DeviceEvent = {device:string;event:string;at:string};
export type DeviceOverview = {
  sessions?:DeviceSession[];
  history?:DeviceEvent[];
  notice?:DeviceNotice|null;
  count?:number;
};
export type DeviceIntent = "poll"|"list"|"dismiss"|"revoke"|"others"|"leave";

export function deviceTime(value:string) {
  return new Date(value).toLocaleString("en-AU",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",second:"2-digit"});
}
