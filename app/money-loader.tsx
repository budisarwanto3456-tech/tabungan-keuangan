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

export function SplashScreen({ready,dark,onDone}:{ready:boolean;dark:boolean;onDone:(done:boolean)=>void}){
 const root=useRef<HTMLDivElement>(null);
 const [minimumElapsed,setMinimumElapsed]=useState(false),[leaving,setLeaving]=useState(false);
 useEffect(()=>{const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;const resize=()=>root.current?.style.setProperty('--splash-zoom',String(Math.max(window.innerWidth,window.innerHeight)/72*1.55));resize();window.addEventListener('resize',resize);const start=window.setTimeout(()=>setMinimumElapsed(true),reduced?0:2500);return()=>{clearTimeout(start);window.removeEventListener('resize',resize)}},[]);
 useEffect(()=>{
  if(!ready||!minimumElapsed)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){onDone(true);return}
  setLeaving(true);
  const end=window.setTimeout(()=>onDone(true),1000);return()=>clearTimeout(end);
 },[ready,minimumElapsed,onDone]);
 return <div ref={root} className={'finora-splash '+(dark?'splash-dark ':'')+(leaving?'splash-leaving':'')} aria-busy={!ready}>
  <div className="splash-center">
   <div className="splash-emblem"><img src="/brand/logo-512.png" alt="Finora" width={72} height={72} fetchPriority="high"/></div>
   <div className="splash-money"><MoneyLoader label="Menyiapkan Finora"/></div>
  </div>
 </div>
}
