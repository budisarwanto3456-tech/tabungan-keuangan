import {notificationRules,transactionNotifications,normalizePrefs,type NotificationItem} from './notifications.ts';
import type {Query,FamilyUser} from './family-savings';
import type {SharedWorkspace} from './family-workspace';
export async function familyInbox(q:Query,user:FamilyUser,workspace:SharedWorkspace,action?:{all?:boolean;key?:string}):Promise<NotificationItem[]>{
 // Preferences belong to the viewer; family content is never placed in a personal inbox.
 const [settings]=await q('SELECT enabled,preferences FROM finora_notification_settings WHERE user_id=$1',[user.id]);
 if(!settings?.enabled)return [];
 const prefs=normalizePrefs(settings.preferences),data=workspace.data;
 const sorted=[...data.tx].sort((a,b)=>String(b.date+(b.time||'')).localeCompare(String(a.date+(a.time||'')))).slice(0,100);
 const byKey=new Map(sorted.map(t=>[t.type+':'+t.id,t.date]));
 const items=[...notificationRules(data as any,prefs,new Date(Date.now()+7*3600000).toISOString().slice(0,10)),...transactionNotifications({tx:[]},{...data,tx:sorted} as any,prefs).map(n=>({...n,created_at:byKey.get(n.event_key)+'T00:00:00+07:00'}))].slice(0,100);
 if(action){
  const valid=items.filter(n=>action.all===true||n.event_key===action.key).map(n=>n.event_key);
  if(valid.length)await q('INSERT INTO finora_family_notification_reads(family_id,user_id,event_key) SELECT $1,$2,k FROM unnest($3::text[]) AS k ON CONFLICT DO NOTHING',[workspace.family.id,user.id,valid]);
 }
 const reads=await q('SELECT event_key,read_at FROM finora_family_notification_reads WHERE family_id=$1 AND user_id=$2 AND event_key=ANY($3::text[])',[workspace.family.id,user.id,items.map(n=>n.event_key)]);
 const readMap=new Map(reads.map(r=>[r.event_key,r.read_at]));
 return items.map(n=>({...n,read_at:readMap.get(n.event_key)||null}));
}
