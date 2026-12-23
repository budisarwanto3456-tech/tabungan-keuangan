import {summarizeMonth,type SummaryTransaction} from './dashboard-summary';
export type {SummaryTransaction} from './dashboard-summary';
export type CashPoint={label:string;detail:string;inc:number;out:number};
export function cashFlowSeries(rows:readonly SummaryTransaction[],month:string,range:'month'|'six'):CashPoint[]{
 const [year,m]=month.split('-').map(Number);
 if(range==='month'){
  const monthName=new Date(year,m-1,1,12).toLocaleDateString('id-ID',{month:'short',year:'numeric'});
  const last=new Date(year,m,0).getDate();
  return summarizeMonth(rows,month).bars.map((b,i)=>{
   const start=i*5+1,end=i===5?last:start+4;
   const label=String(start).padStart(2,'0')+'–'+String(end).padStart(2,'0');
   return {...b,label,detail:label+' '+monthName};
  });
 }
 const months=Array.from({length:6},(_,i)=>{
  const d=new Date(year,m-6+i,1,12);
  const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
  return {key,label:d.toLocaleDateString('id-ID',{month:'short'}),detail:d.toLocaleDateString('id-ID',{month:'long',year:'numeric'}),inc:0,out:0};
 });
 const byMonth=new Map(months.map(p=>[p.key,p]));
 for(const t of rows){
  const p=byMonth.get(t.date.slice(0,7));if(!p)continue;
  if(t.type==='income')p.inc+=t.amount;else if(t.type==='expense')p.out+=t.amount;
 }
 return months.map(({key,...p})=>p);
}
// Horizontal tangents at each observed data point prevent interpolation overshoot.
export function curvePath(points:readonly (readonly [number,number])[]):string{
 if(!points.length)return '';
 let path='M '+points[0][0]+' '+points[0][1];
 for(let i=1;i<points.length;i++){const [x0,y0]=points[i-1],[x1,y1]=points[i],middle=(x0+x1)/2;path+=' C '+middle+' '+y0+' '+middle+' '+y1+' '+x1+' '+y1}
 return path;
}
