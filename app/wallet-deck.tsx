'use client';
import {useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Layers,Wallet,Nfc,Landmark,Smartphone,Banknote} from 'lucide-react';
import type {ReactNode} from 'react';
type Account={id:string;name:string;type:string;initial:number;color:string};
function theme(a:Account){const n=a.name.toLowerCase();if(n.includes('bca'))return 'blue';if(n.includes('jago')||n.includes('shopee')||n.includes('bni'))return 'amber';if(n.includes('gopay')||n.includes('dana')||n.includes('mandiri'))return 'cyan';if(n.includes('ovo'))return 'purple';if(n.includes('bri'))return 'blue';if(a.type==='Cash')return 'graphite';return 'lime'}
function WalletCard({a,money,balance,actions}:{a:Account;money:(n:number)=>string;balance:(a:Account)=>number;actions:(a:Account)=>ReactNode}){
 const Icon=a.type==='Bank'?Landmark:a.type==='E-wallet'?Smartphone:Banknote;
 return <article className={'wallet-card wallet-'+theme(a)}><div className="wallet-top"><div className="wallet-brand"><Icon size={21}/><div><strong>{a.name}</strong><small>{a.type}</small></div></div>{actions(a)}</div><div className="wallet-chip-row">{a.type==='Bank'?<span className="wallet-chip"/>:<Wallet size={27}/>}<Nfc size={23}/></div><div className="wallet-bottom"><div><small>Saldo tersedia</small><h2>{money(balance(a))}</h2><small>Saldo awal {money(a.initial)}</small></div><img src="/brand/logo-192.png" alt="" width={32} height={32}/></div></article>
}
export default function WalletDeck({accounts,money,balance,actions}:{accounts:Account[];money:(n:number)=>string;balance:(a:Account)=>number;actions:(a:Account)=>ReactNode}){
 const [index,setIndex]=useState(0),[expanded,setExpanded]=useState(false);const start=useRef<number|null>(null);const n=accounts.length;const i=n?index%n:0;
 if(!n)return null;
 const move=(d:number)=>setIndex((i+d+n)%n);
 const render=(a:Account)=><WalletCard key={a.id} a={a} money={money} balance={balance} actions={actions}/>;
 return <><div className="wallet-desktop">{accounts.map(render)}</div><div className="wallet-mobile"><div className="deck-toolbar"><span>{i+1} dari {n} rekening</span><button className="btn" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}><Layers size={17}/>{expanded?'Tumpuk kartu':'Buka semua'}</button></div>{expanded?<div className="wallet-expanded">{accounts.map(render)}</div>:<><div className={'wallet-stack '+(n>1?'has-stack':'')} onTouchStart={e=>{start.current=e.touches[0].clientX}} onTouchEnd={e=>{if(start.current===null)return;const diff=e.changedTouches[0].clientX-start.current;start.current=null;if(Math.abs(diff)>45)move(diff<0?1:-1)}}>{n>2&&<div className={'wallet-peek peek-back wallet-'+theme(accounts[(i+2)%n])}/ >}{n>1&&<div className={'wallet-peek peek-mid wallet-'+theme(accounts[(i+1)%n])}/ >}{render(accounts[i])}</div>{n>1&&<div className="deck-controls"><button aria-label="Rekening sebelumnya" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><div className="deck-dots">{accounts.map((a,j)=><button key={a.id} className={j===i?'active':''} onClick={()=>setIndex(j)} aria-label={'Pilih '+a.name} aria-pressed={j===i}/>)}</div><button aria-label="Rekening berikutnya" onClick={()=>move(1)}><ChevronRight size={20}/></button></div>}</>}</div></>
}
