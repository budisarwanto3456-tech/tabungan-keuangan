import {neon} from '@neondatabase/serverless';
import {normalizePrefs,notificationRules,jakartaDay,type NotificationItem} from './notifications';
import {sendPush,vapidKeys,validPushKeys,type PushDetail} from './push';
export const notificationQuery=(url:string)=>{const sql=neon(url);return async(q:string,p:any[]=[])=>await sql.query(q,p) as any[]};
export type Query=ReturnType<typeof notificationQuery>;
export async function insertNotifications(query:Query,userId:string,events:NotificationItem[]){
 if(!events.length)return [];
 const rows=await query("INSERT INTO finora_notifications(user_id,event_key,kind,title,body) SELECT $1,x.event_key,x.kind,x.title,x.body FROM jsonb_to_recordset($2::jsonb) AS x(event_key text,kind text,title text,body text) ON CONFLICT(user_id,event_key) DO NOTHING RETURNING event_key,kind,title,body",[userId,JSON.stringify(events)]);return rows as NotificationItem[];
}
export async function syncNotifications(query:Query,userId:string,prefs:unknown,day=jakartaDay()){
 const rows=await query("SELECT 'accounts' AS module,payload FROM finora_accounts WHERE user_id=$1 UNION ALL SELECT 'tx',payload FROM finora_transactions WHERE user_id=$1 UNION ALL SELECT 'goals',payload FROM finora_goals WHERE user_id=$1 UNION ALL SELECT 'budgets',payload FROM finora_budgets WHERE user_id=$1 UNION ALL SELECT 'debts',payload FROM finora_debts WHERE user_id=$1 UNION ALL SELECT 'events',payload FROM finora_events WHERE user_id=$1",[userId]);
 const workspace:Record<string,any[]>={};for(const row of rows)(workspace[row.module]??=[]).push(row.payload);
 const events=notificationRules(workspace,normalizePrefs(prefs),day);
 return insertNotifications(query,userId,events);
}
export async function scheduledNotifications(env:{DATABASE_URL?:string;FINORA_APP_ORIGIN?:string},date=new Date()){
 if(!env.DATABASE_URL)return;
 const q=notificationQuery(env.DATABASE_URL),day=jakartaDay(date);
 // Private app: retain a bounded batch, no polling when no users opt in.
 const users=await q('SELECT user_id,preferences FROM finora_notification_settings WHERE enabled=true ORDER BY user_id LIMIT 8');
 for(const user of users){try{await syncNotifications(q,user.user_id,user.preferences,day)}catch{console.error('Finora notification rules failed')}}
 const keys=await vapidKeys(q);if(!keys)return;
 // A single reminder per device/day, only for fresh unread notifications.
 const devices=await q("SELECT d.endpoint_hash,d.endpoint,d.p256dh,d.auth_secret,d.show_details FROM finora_notification_devices d JOIN finora_notification_settings s ON s.user_id=d.user_id AND s.enabled WHERE (d.last_push_day IS NULL OR d.last_push_day<$1::date) AND EXISTS(SELECT 1 FROM finora_notifications n WHERE n.user_id=d.user_id AND n.read_at IS NULL AND n.created_at>now()-interval '26 hours') ORDER BY d.endpoint_hash LIMIT 5",[day]);
 for(const d of devices){try{const claim=await q('UPDATE finora_notification_devices SET last_push_day=$1::date WHERE endpoint_hash=$2 AND (last_push_day IS NULL OR last_push_day<$1::date) RETURNING endpoint_hash',[day,d.endpoint_hash]);if(!claim.length)continue;const [item]=await q("SELECT n.event_key,n.title,n.body FROM finora_notifications n JOIN finora_notification_devices d ON d.user_id=n.user_id WHERE d.endpoint_hash=$1 AND n.read_at IS NULL AND n.created_at>now()-interval '26 hours' ORDER BY n.created_at DESC,n.event_key LIMIT 1",[d.endpoint_hash]);if(!item)continue;const result=await sendPush(d.endpoint,keys,env.FINORA_APP_ORIGIN||'https://finora.budisarwanto3456.workers.dev',detailFor(d,item));if(result.expired)await q('DELETE FROM finora_notification_devices WHERE endpoint_hash=$1',[d.endpoint_hash]);else if(!result.accepted)console.warn('Finora push not accepted',result.status)}catch{console.warn('Finora push delivery failed')}}
}

// Only called after a committed write containing newly inserted notifications.
export function detailFor(d:any,item:{event_key:string;title:string;body:string}):PushDetail|undefined{
 const subscription={p256dh:d.p256dh,auth:d.auth_secret};
 return d.show_details&&validPushKeys(subscription)?{...subscription,message:{title:item.title,body:item.body,tag:item.event_key}}:undefined;
}
export async function notifyDevices(query:Query,userId:string,origin:string,events:NotificationItem[]){
 const keys=await vapidKeys(query);if(!keys)return;
 const devices=await query('SELECT d.endpoint_hash,d.endpoint,d.p256dh,d.auth_secret,d.show_details FROM finora_notification_devices d JOIN finora_notification_settings s ON s.user_id=d.user_id AND s.enabled WHERE d.user_id=$1 LIMIT 5',[userId]);
 await Promise.all(devices.map(async d=>{
  const ordered=[...events].sort((a,b)=>Number(b.kind==='income'||b.kind==='expense')-Number(a.kind==='income'||a.kind==='expense'));
  const messages=d.show_details&&validPushKeys({p256dh:d.p256dh,auth:d.auth_secret})?ordered.slice(0,5).map(item=>detailFor(d,item)):[undefined];
  if(ordered.length>5&&messages.length===5)messages[4]=detailFor(d,{event_key:'batch:'+crypto.randomUUID(),title:'Notifikasi lainnya',body:(ordered.length-4)+' notifikasi baru lainnya. Buka kotak masuk Finora.'});
  for(const message of messages){const result=await sendPush(d.endpoint,keys,origin,message);
   if(result.expired){await query('DELETE FROM finora_notification_devices WHERE endpoint_hash=$1 AND user_id=$2',[d.endpoint_hash,userId]);break}
   if(!result.accepted)console.warn('Finora immediate push failed',result.status,result.reason);
  }
 }));
}
