'use client';
import {useId,useMemo,useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,ChartNoAxesCombined} from 'lucide-react';
import {cashFlowSeries,curvePath,type SummaryTransaction} from '../lib/cash-flow';

type FlowFilter='all'|'income'|'expense';
const options=[{key:'all',label:'Semua'},{key:'income',label:'Pemasukan'},{key:'expense',label:'Pengeluaran'}] as const;
const shortCurrency=new Intl.NumberFormat('id-ID',{notation:'compact',maximumFractionDigits:1});
const X=(i:number)=>25+i*50;
const Y=(v:number,max:number)=>140-v/max*132;
const axisMoney=(v:number)=>v===0?'0':shortCurrency.format(v);
export default function CashFlowChart({transactions,month,money,hidden}:{transactions:readonly SummaryTransaction[];month:string;money:(n:number)=>string;hidden:boolean}){
 const [filter,setFilter]=useState<FlowFilter>('all');
 const [range,setRange]=useState<'month'|'six'>('month');
 const [selected,setSelected]=useState<number|null>(null);
 const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const points=useMemo(()=>cashFlowSeries(transactions,month,range),[transactions,month,range]);
 const inc=points.reduce((s,p)=>s+p.inc,0),out=points.reduce((s,p)=>s+p.out,0);
 const series=[{key:'income' as const,field:'inc' as const,label:'Pemasukan'},{key:'expense' as const,field:'out' as const,label:'Pengeluaran'}].filter(s=>filter==='all'||s.key===filter);
 const peak=Math.max(0,...series.flatMap(s=>points.map(p=>p[s.field])));
 const scale=peak>0?Math.max(1,Math.pow(10,Math.floor(Math.log10(peak)))):1000;
 const max=peak?Math.ceil(peak/scale)*scale:1000;
 const current=selected===null?null:points[selected];
 const period=new Date(month+'-01T12:00:00').toLocaleDateString('id-ID',{month:'long',year:'numeric'});
 const title=range==='month'?period:'6 bulan hingga '+period;
 const reset=()=>setSelected(null);
 const total=filter==='income'?inc:filter==='expense'?out:inc-out;
 return <section className="card cashflow cashflow-modern" aria-label="Analitik arus kas">
  <div className="card-head"><div><h3>Arus kas</h3><p>{title}</p></div><span className="cashflow-icon"><ChartNoAxesCombined size={20}/></span></div>
  <div className="cashflow-controls">
   <div className="cashflow-filters" role="group" aria-label="Filter arus kas">{options.map(o=><button type="button" key={o.key} className={'cashflow-filter '+o.key} aria-pressed={filter===o.key} onClick={()=>{setFilter(o.key);reset()}}>{o.key!=='all'&&<i/>}{o.label}</button>)}</div>
   <div className="cashflow-ranges" role="group" aria-label="Periode grafik">
    <button type="button" aria-pressed={range==='month'} onClick={()=>{setRange('month');reset()}}>Bulanan</button>
    <button type="button" aria-pressed={range==='six'} onClick={()=>{setRange('six');reset()}}>6 bulan</button>
   </div>
  </div>
  <div className="cashflow-summary"><div><small>{filter==='all'?'Arus kas bersih':filter==='income'?'Total pemasukan':'Total pengeluaran'}</small><strong className={filter==='expense'||total<0?'cashflow-red':'cashflow-green'}>{money(total)}</strong></div>{filter==='all'&&<div className="cashflow-totals"><span className="cashflow-green"><ArrowDownLeft size={14}/>{money(inc)}</span><span className="cashflow-red"><ArrowUpRight size={14}/>{money(out)}</span></div>}</div>
  <div className="cashflow-readout" aria-live="polite">
   {current?<><span>{current.detail}</span>{series.map(s=><strong key={s.key} className={'cashflow-value '+s.key}><i/>{money(current[s.field])}</strong>)}</>:<span>{peak?'Sentuh atau pilih titik untuk melihat nominal.':'Belum ada transaksi pada periode ini.'}</span>}
  </div>
  <div className="cashflow-graph">
   <div className="cashflow-axis" aria-hidden="true">{[max,max/2,0].map((n,i)=><span key={i}>{hidden?'••':axisMoney(n)}</span>)}</div>
   <div className="cashflow-plot">
    <svg viewBox="0 0 300 148" preserveAspectRatio="none" className="cashflow-svg" aria-hidden="true">
     <defs>{series.map(s=><linearGradient id={id+s.key} key={s.key} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.key==='income'?'var(--cash-income)':'var(--cash-expense)'} stopOpacity=".24"/><stop offset="100%" stopColor={s.key==='income'?'var(--cash-income)':'var(--cash-expense)'} stopOpacity=".015"/></linearGradient>)}</defs>
     {[8,74,140].map(y=><line key={y} x1="0" x2="300" y1={y} y2={y} className="cashflow-gridline" vectorEffect="non-scaling-stroke"/>)}
     {series.map(s=>{const coords=points.map((p,i)=>[X(i),Y(p[s.field],max)] as const);const path=curvePath(coords);return <g key={s.key} className={'cashflow-series '+s.key}><path fill={'url(#'+id+s.key+')'} d={path+' L 275 140 L 25 140 Z'}/><path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/></g>})}
     {selected!==null&&<line className="cashflow-cursor" x1={X(selected)} x2={X(selected)} y1="3" y2="140" vectorEffect="non-scaling-stroke"/>}
    </svg>
    {selected!==null&&series.map(s=><span aria-hidden="true" className={'cashflow-point '+s.key} key={s.key} style={{left:X(selected)/3+'%',top:Y(points[selected][s.field],max)/148*100+'%'}}/>)}
    <div className="cashflow-hitboxes">{points.map((p,i)=><button key={p.detail} type="button" tabIndex={-1} aria-label={p.detail+', '+series.map(s=>s.label+' '+money(p[s.field])).join(', ')} aria-pressed={selected===i} onClick={()=>setSelected(i)} onFocus={()=>setSelected(i)} onPointerEnter={e=>{if(e.pointerType==='mouse')setSelected(i)}}/>)}</div>
   </div>
   <div className="cashflow-labels">{points.map((p,i)=><button key={p.detail} type="button" aria-label={p.detail+', '+series.map(s=>s.label+' '+money(p[s.field])).join(', ')} aria-pressed={selected===i} onClick={()=>setSelected(i)}>{p.label}</button>)}</div>
  </div>
 </section>
}
