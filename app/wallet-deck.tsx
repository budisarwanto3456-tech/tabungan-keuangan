'use client';
import {useEffect,useRef,useState} from 'react';
import {useMobile} from './use-mobile';
import {AccountArt} from './transaction-art';
import {Layers,Wallet,Nfc,Landmark,Smartphone,Banknote,Plus} from 'lucide-react';
import type {ReactNode,PointerEvent,CSSProperties} from 'react';
type Account={id:string;name:string;type:string;initial:number;color:string};
function theme(a:Account){const n=a.name.toLowerCase();if(n.includes('bca'))return 'blue';if(n.includes('jago')||n.includes('shopee')||n.includes('bni'))return 'amber';if(n.includes('gopay')||n.includes('dana')||n.includes('mandiri'))return 'cyan';if(n.includes('ovo'))return 'purple';if(n.includes('bri'))return 'blue';if(a.type==='Cash')return 'graphite';return 'lime'}
let shimmerObserver:IntersectionObserver|undefined;
function watchShimmer(el:HTMLElement){
 if(!('IntersectionObserver' in window)){el.dataset.shimmer='on';return()=>{delete el.dataset.shimmer}}
 shimmerObserver??=new IntersectionObserver(entries=>{for(const e of entries)(e.target as HTMLElement).dataset.shimmer=e.isIntersecting?'on':'off'},{threshold:.12});
 shimmerObserver.observe(el);
 return()=>shimmerObserver?.unobserve(el);
}
function WalletCard({a,money,balance,actions,onAddMoney}:{a:Account;money:(n:number)=>string;balance:(a:Account)=>number;actions:(a:Account)=>ReactNode;onAddMoney:(a:Account)=>void}){
 const element=useRef<HTMLElement|null>(null),bounds=useRef<DOMRect|null>(null),frame=useRef(0),touching=useRef(false),motionAllowed=useRef(true);
 useEffect(()=>{
  const el=element.current;if(!el)return;
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{motionAllowed.current=!media.matches;if(media.matches)reset()};
  sync();media.addEventListener('change',sync);
  const unwatch=watchShimmer(el);
  return()=>{media.removeEventListener('change',sync);unwatch();if(frame.current)cancelAnimationFrame(frame.current)};
 },[]);
 function reset(){touching.current=false;bounds.current=null;if(frame.current){cancelAnimationFrame(frame.current);frame.current=0}const el=element.current;if(el){el.style.removeProperty('--tilt-x');el.style.removeProperty('--tilt-y');el.removeAttribute('data-tilting')}}
 function prime(e:PointerEvent<HTMLElement>){if(!motionAllowed.current||(e.target as HTMLElement).closest('button,input,select,a'))return;bounds.current=e.currentTarget.getBoundingClientRect();if(e.pointerType!=='mouse')touching.current=true}
 function tilt(e:PointerEvent<HTMLElement>){
  if(!motionAllowed.current||(e.pointerType!=='mouse'&&!touching.current))return;
  if((e.target as HTMLElement).closest('button,input,select,a'))return;
  const box=bounds.current??e.currentTarget.getBoundingClientRect();bounds.current=box;
  const x=Math.max(-1,Math.min(1,(e.clientX-box.left)/box.width*2-1)),y=Math.max(-1,Math.min(1,(e.clientY-box.top)/box.height*2-1));
  if(frame.current)cancelAnimationFrame(frame.current);
  frame.current=requestAnimationFrame(()=>{const el=element.current;if(!el)return;el.style.setProperty('--tilt-x',(-y*5).toFixed(2)+'deg');el.style.setProperty('--tilt-y',(x*6).toFixed(2)+'deg');el.dataset.tilting='true';frame.current=0});
 }
 const balanceLabel=money(balance(a));
 return <article ref={element} className={'wallet-card wallet-'+theme(a)} onPointerEnter={e=>{if(e.pointerType==='mouse')prime(e)}} onPointerDown={prime} onPointerMove={tilt} onPointerLeave={reset} onPointerUp={reset} onPointerCancel={reset}><div className="wallet-sheen" aria-hidden="true"/><div className="wallet-top"><div className="wallet-brand"><AccountArt account={a}/><div><strong>{a.name}</strong><small>{a.type}</small></div></div>{actions(a)}</div><div className="wallet-chip-row">{a.type==='Bank'?<span className="wallet-chip"/>:<Wallet size={27}/>}<Nfc size={23}/></div><div className="wallet-bottom"><div><small>Saldo tersedia</small><h2 style={{'--wallet-balance-length':Math.max(1,balanceLabel.length)} as CSSProperties}>{balanceLabel}</h2><button type="button" className="wallet-add-money" aria-label={'Tambah uang ke '+a.name} onClick={()=>onAddMoney(a)}><Plus size={16} aria-hidden="true"/> Tambah uang</button></div><img src="/brand/logo-192.png" alt="" width={32} height={32}/></div></article>
}
export default function WalletDeck({accounts,money,balance,actions,onAddMoney}:{accounts:Account[];money:(n:number)=>string;balance:(a:Account)=>number;actions:(a:Account)=>ReactNode;onAddMoney:(a:Account)=>void}){
 const mobile=useMobile();
 const [index,setIndex]=useState(0),[expanded,setExpanded]=useState(false);const start=useRef<{x:number;y:number}|null>(null);const n=accounts.length;const i=n?index%n:0;
 if(!n)return null;
 const move=(d:number)=>setIndex((i+d+n)%n);
 const render=(a:Account)=><WalletCard key={a.id} a={a} money={money} balance={balance} actions={actions} onAddMoney={onAddMoney}/>;
 return !mobile?<div className="wallet-desktop">{accounts.map(render)}</div>:<div className="wallet-mobile"><div className="deck-toolbar"><span>{n} rekening</span><button className="btn" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}><Layers size={17}/>{expanded?'Tumpuk kartu':'Buka semua'}</button></div>{expanded?<div className="wallet-expanded">{accounts.map(render)}</div>:<><div className={'wallet-stack '+(n>1?'has-stack':'')} tabIndex={0} role="group" aria-label={'Rekening '+(i+1)+' dari '+n+'. Geser ke kiri atau kanan atau gunakan tombol panah.'} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'){e.preventDefault();move(1)}}} onTouchStart={e=>{if((e.target as HTMLElement).closest('button'))return;const t=e.touches[0];start.current={x:t.clientX,y:t.clientY}}} onTouchCancel={()=>{start.current=null}} onTouchEnd={e=>{const s=start.current;start.current=null;if(!s)return;const t=e.changedTouches[0];const diff=t.clientX-s.x;if(Math.abs(diff)>45&&Math.abs(diff)>Math.abs(t.clientY-s.y)*1.3)move(diff<0?1:-1)}}>{n>2&&<div className={'wallet-peek peek-back wallet-'+theme(accounts[(i+2)%n])}/ >}{n>1&&<div className={'wallet-peek peek-mid wallet-'+theme(accounts[(i+1)%n])}/ >}{render(accounts[i])}</div></>}</div>
}

