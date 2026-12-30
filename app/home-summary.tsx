'use client';

import type {CSSProperties} from 'react';
import {ArrowDownLeft,ArrowRight,ArrowUpRight,CalendarDays,ChartNoAxesCombined,ChevronDown,Eye,EyeOff,Target} from 'lucide-react';
import {FeatureIcon} from './feature-icons';

const monthFormat=new Intl.DateTimeFormat('id-ID',{month:'short',year:'numeric',timeZone:'UTC'});

// Match Finora's WIB financial day rather than the server's timezone.
export function homeGreeting(now=new Date()){
 const hour=(now.getUTCHours()+7)%24;
 return hour<4||hour>=18?'Selamat malam':hour<11?'Selamat pagi':hour<15?'Selamat siang':'Selamat sore';
}

// Include the last year (including empty months) and any older recorded period.
export function homeMonths(current:string,dates:readonly string[]){
 const [year,month]=current.split('-').map(Number);
 const periods=new Set<string>();
 for(let i=0;i<12;i++){
  const d=new Date(Date.UTC(year,month-1-i,1));
  periods.add(d.toISOString().slice(0,7));
 }
 for(const date of dates){
  const period=date.slice(0,7);
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(period)&&period<=current)periods.add(period);
 }
 return [...periods].sort().reverse();
}

export function cashShares(income:number,expense:number){
 const sum=income+expense;
 if(sum<=0)return null;
 const inShare=income/sum*100;
 const rounded=Math.round(inShare);
 return {inShare,rounded,outRounded:100-rounded};
}

type Props={
 total:number;income:number;expense:number;saved:number;accounts:number;goals:number;
 hidden:boolean;money:(value:number)=>string;month:string;months:readonly string[];
 onMonth:(value:string)=>void;onHidden:()=>void;onAccounts:()=>void;onSavings:()=>void;
};
const numberStyle=(value:string)=>({'--number-length':Math.max(8,value.length)} as CSSProperties);

function FlowMetric({kind,value}:{kind:'income'|'expense';value:string}){
 const Icon=kind==='income'?ArrowDownLeft:ArrowUpRight;
 return <div className={'home-flow-metric '+kind}>
  <span className="home-flow-symbol"><Icon size={25} strokeWidth={2.3} aria-hidden="true"/></span>
  <span className="home-flow-label">{kind==='income'?'Pemasukan':'Pengeluaran'}</span>
  <strong className="home-flow-value" style={numberStyle(value)}>{value}</strong>
 </div>;
}

export default function HomeSummary({total,income,expense,saved,accounts,goals,hidden,money,month,months,onMonth,onHidden,onAccounts,onSavings}:Props){
 const totalText=money(total),net=income-expense;
 const netText=hidden?money(0):net>0?'+'+money(net):net<0?'−'+money(Math.abs(net)):money(0);
 const shares=hidden?null:cashShares(income,expense);
 const extreme=!!shares&&(shares.inShare<18||shares.inShare>82);
 const netTone=hidden||net===0?'neutral':net>0?'income':'expense';
 const wideMetrics=!hidden&&Math.max(money(income).length,money(expense).length)>16;
 return <div className="home-overview-finance">
  <div className="home-balance-area">
   <section className="home-balance-card" aria-label="Total saldo seluruh rekening">
    <div className="home-balance-label"><span>Total saldo</span><button type="button" className="home-balance-eye" aria-label={hidden?'Tampilkan nominal':'Sembunyikan nominal'} onClick={onHidden}>{hidden?<EyeOff size={19} aria-hidden="true"/>:<Eye size={19} aria-hidden="true"/>}</button></div>
    <div className="home-balance-art" aria-hidden="true"><FeatureIcon name="wallet"/></div>
    <strong className="home-balance-value" style={numberStyle(totalText)}>{totalText}</strong>
    <div className="home-balance-footer">
     <span className="home-account-count"><i aria-hidden="true"/>{accounts} rekening aktif</span>
     <button type="button" className="home-account-link" onClick={onAccounts}>Lihat rekening <ArrowRight size={17} aria-hidden="true"/></button>
    </div>
   </section>
   <button type="button" className="home-savings-quick" onClick={onSavings}><Target size={19} aria-hidden="true"/><span>Tabungan<small>{goals} target tabungan</small></span><strong>{money(saved)}</strong><ArrowRight size={16} aria-hidden="true"/></button>
  </div>
  <section className="home-finance-summary card" aria-labelledby="home-finance-title">
   <div className="home-finance-heading">
    <h2 id="home-finance-title">Ringkasan keuangan</h2>
    <div className="home-period-select"><CalendarDays size={16} aria-hidden="true"/>
     <select aria-label="Periode ringkasan keuangan" value={month} onChange={e=>{if(months.includes(e.target.value))onMonth(e.target.value)}}>
      {months.map(value=><option key={value} value={value}>{monthFormat.format(new Date(value+'-01T12:00:00Z'))}</option>)}
     </select><ChevronDown size={14} aria-hidden="true"/>
    </div>
   </div>
   <div className="home-flow-metrics" data-long={wideMetrics}>
    <FlowMetric kind="income" value={money(income)}/>
    <FlowMetric kind="expense" value={money(expense)}/>
   </div>
   {shares?<div className="home-ratio-group">
    <div className={'home-ratio-bar'+(extreme?' is-extreme':'')} role="img" aria-label={`Porsi arus kas: pemasukan ${shares.rounded}%, pengeluaran ${shares.outRounded}%`}>
     <div className="home-ratio-income" style={{width:shares.inShare+'%'}}>{!extreme&&<span>{shares.rounded}%</span>}</div>
     <div className="home-ratio-expense" style={{width:(100-shares.inShare)+'%'}}>{!extreme&&<span>{shares.outRounded}%</span>}</div>
    </div>{extreme&&<div className="home-ratio-labels"><span>Pemasukan {shares.rounded}%</span><span>Pengeluaran {shares.outRounded}%</span></div>}
   </div>:<div className="home-ratio-empty">{hidden?'Nominal disembunyikan':'Belum ada arus kas'}</div>}
   <div className={'home-net-flow '+netTone} data-long={!hidden&&netText.length>17}>
    <ChartNoAxesCombined size={21} aria-hidden="true"/><span>Arus kas bersih</span>
    <strong style={numberStyle(netText)}>{netText}</strong>
   </div>
  </section>
 </div>;
}
