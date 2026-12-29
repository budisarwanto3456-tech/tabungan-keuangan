'use client';
import {useEffect,useState,useRef} from 'react';

/** Lightweight, original CSS artwork: no image download or animation library. */
export function MoneyLoader({small=false,label='Memuat…',className=''}:{small?:boolean;label?:string;className?:string}){
 return <span className={'money-loader '+(small?'money-loader-small ':'')+className} role="status" aria-label={label}>
  <span className="money-loader-art" aria-hidden="true">
   <span className="money-note money-note-back"><i/></span>
   <span className="money-note money-note-front"><i/><b>Rp</b><em/></span>
   <span className="money-coin"><b>Rp</b></span>
  </span>
  {!small&&<span className="money-loader-label">{label}</span>}
 </span>
}

/** The supplied four-second Finora motion plays once; never block app entry if media fails. */
export function SplashScreen({ready,onDone}:{ready:boolean;onDone:(done:boolean)=>void}){
 const video=useRef<HTMLVideoElement>(null);
 const [phase,setPhase]=useState<'boot'|'playing'|'ended'|'static'>('boot');
 const [leaving,setLeaving]=useState(false);
 useEffect(()=>{
  // Full brand motion once per tab/session; reloads, Data Saver and slow
  // connections use the original lightweight logo instead of downloading video.
  const connection=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  let seen=false;try{seen=sessionStorage.getItem('finora-motion-played-v2')==='1'}catch{}
  if(seen||window.matchMedia('(prefers-reduced-motion: reduce)').matches||connection?.saveData||/^(slow-2g|2g|3g)$/.test(connection?.effectiveType||'')){setPhase('static');return}
  setPhase(p=>p==='boot'?'playing':p);
  // A stalled download or unsupported decoder must not keep users on the splash.
  const timeout=window.setTimeout(()=>setPhase(p=>p==='playing'?'static':p),6500);
  return()=>clearTimeout(timeout);
 },[]);
 useEffect(()=>{
  if(phase!=='playing'||!video.current)return;
  let active=true;
  video.current.muted=true;
  const result=video.current.play();
  result?.catch(()=>{if(active)setPhase('static')});
  return()=>{active=false};
 },[phase]);
 useEffect(()=>{
  if(!ready||(phase!=='ended'&&phase!=='static'))return;
  try{sessionStorage.setItem('finora-motion-played-v2','1')}catch{}
  if(phase==='static'){onDone(true);return}
  setLeaving(true);
  const timeout=window.setTimeout(()=>onDone(true),260);
  return()=>clearTimeout(timeout);
 },[ready,phase,onDone]);
 return <div className={'finora-splash splash-motion'+(leaving?' splash-leaving':'')} aria-busy={!ready||phase==='boot'||phase==='playing'}>
  {(phase==='playing'||phase==='ended')&&<video ref={video} className="splash-media" src="/motion/finora-splash-white-v1.mp4" muted playsInline preload="auto" disablePictureInPicture aria-hidden="true" onEnded={()=>setPhase('ended')} onError={()=>setPhase('static')}/>}
  {(phase==='boot'||phase==='static')&&<img className="splash-static-logo" src="/brand/logo-192.png" alt="Finora" width={84} height={84} fetchPriority="high"/>}
  <span className="splash-accessible">Finora</span>
  {!ready&&(phase==='ended'||phase==='static')&&<div className="splash-wait" role="status"><MoneyLoader small label="Menyiapkan Finora"/><span>Menyiapkan Finora…</span></div>}
 </div>
}

