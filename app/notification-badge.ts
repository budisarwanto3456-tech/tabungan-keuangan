'use client';
import {familyNotificationApi} from './family-notification-api';
import {useEffect,useState} from 'react';
import {notificationApi as api,pushDevice} from './notification-device';
import type {NotificationItem} from '../lib/notifications';
export async function disconnectNotificationDevice(userId:string){return pushDevice.detach(userId)}
export function useNotificationBadge(userId?:string,familyId?:string){
 const [count,setCount]=useState(0);
 useEffect(()=>{
  setCount(0);if(!userId){return}
  pushDevice.resume(userId);let active=true,running=false,lastCheck=0;
  const refresh=async(force=false)=>{
   if(!active||running||document.visibilityState==='hidden')return;
   running=true;
   try{const state=await api();const items=familyId?(await familyNotificationApi(familyId)).items:state.items;if(!active||state.userId&&state.userId!==userId)return;setCount(items.filter((n:NotificationItem)=>!n.read_at).length);
    if(force||Date.now()-lastCheck>60000){lastCheck=Date.now();await pushDevice.reconcile(userId,state)}
   }catch{/* Temporary failures do not clear the previous badge or opt-in. */}finally{running=false}
  };
  const fn=()=>void refresh(),online=()=>void refresh(true),changed=(e:MessageEvent)=>{if(e.data?.type==='finora-push-changed')online();else if(e.data?.type==='finora-notification')fn()};
  fn();window.addEventListener('focus',fn);window.addEventListener('online',online);window.addEventListener('finora-notifications-changed',fn);document.addEventListener('visibilitychange',fn);navigator.serviceWorker?.addEventListener('message',changed);
  const timer=setInterval(fn,5*60*1000);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',fn);window.removeEventListener('online',online);window.removeEventListener('finora-notifications-changed',fn);document.removeEventListener('visibilitychange',fn);navigator.serviceWorker?.removeEventListener('message',changed)}
 },[userId,familyId]);return count
}


