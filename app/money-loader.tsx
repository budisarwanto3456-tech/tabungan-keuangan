'use client';
import {useEffect,useState,useRef} from 'react';
import {useFinoraTheme} from './theme-preference';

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
 const {theme}=useFinoraTheme();
 const glass=theme==='liquid-glass';
 const video=useRef<HTMLVideoElement>(null);
 const [phase,setPhase]=useState<'boot'|'playing'|'ended'|'static'>('boot');
 const [leaving,setLeaving]=useState(false);
 useEffect(()=>{
  if(glass||window.matchMedia('(prefers-reduced-motion: reduce)').matches){setPhase('static');return}
  setPhase(p=>p==='boot'?'playing':p);
  // A stalled download or unsupported decoder must not keep users on the splash.
  const timeout=window.setTimeout(()=>setPhase(p=>p==='playing'?'static':p),6500);
  return()=>clearTimeout(timeout);
 },[glass]);
 useEffect(()=>{
  if(glass||phase!=='playing'||!video.current)return;
  let active=true;
  video.current.muted=true;
  const result=video.current.play();
  result?.catch(()=>{if(active)setPhase('static')});
  return()=>{active=false};
 },[phase,glass]);
 useEffect(()=>{
  if(!ready||(phase!=='ended'&&phase!=='static'))return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){onDone(true);return}
  setLeaving(true);
  const timeout=window.setTimeout(()=>onDone(true),260);
  return()=>clearTimeout(timeout);
 },[ready,phase,onDone]);
 if(glass)return <div className={'finora-splash glass-splash'+(leaving?' splash-leaving':'')} aria-busy={!ready}><div className="glass-splash-brand"><span className="glass-splash-emblem"><img src="/brand/logo-192.png" alt="" width={88} height={88} fetchPriority="high"/></span><strong>finora<span>.</span></strong><span className="glass-splash-progress" aria-hidden="true"/><span className="splash-accessible" role="status">Menyiapkan Finora</span></div></div>;
 return <div className={'finora-splash splash-motion'+(leaving?' splash-leaving':'')} aria-busy={!ready||phase==='boot'||phase==='playing'}>
  {(phase==='boot'||phase==='playing'||phase==='ended')&&<video ref={video} className="splash-media" src="/motion/finora-splash-white-v1.mp4" muted playsInline preload="auto" disablePictureInPicture aria-hidden="true" onEnded={()=>setPhase('ended')} onError={()=>setPhase('static')}/>}
  {phase==='static'&&<img className="splash-media" src="/motion/finora-splash-still-v1.webp" alt="Finora" width={540} height={960} fetchPriority="high"/>}
  <span className="splash-accessible">Finora</span>
  {!ready&&(phase==='ended'||phase==='static')&&<div className="splash-wait" role="status"><MoneyLoader small label="Menyiapkan Finora"/><span>Menyiapkan Finora…</span></div>}
 </div>
}

