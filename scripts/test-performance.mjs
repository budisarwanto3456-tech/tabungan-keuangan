import assert from 'node:assert/strict';
import {summarizeMonth,pageOf} from '../lib/dashboard-summary.ts';
const rows=Array.from({length:10000},(_,i)=>({date:'2026-'+(i%5?'12':'11')+'-'+String(i%31+1).padStart(2,'0'),type:['income','expense','transfer'][i%3],category:['Belanja','Transportasi','Gaji'][i%3],amount:i+1}));
const actual=summarizeMonth(rows,'2026-12');
const monthly=rows.filter(t=>t.date.startsWith('2026-12'));
for(const type of ['income','expense'])assert.equal(actual[type],monthly.filter(t=>t.type===type).reduce((sum,t)=>sum+t.amount,0));
for(const cat of ['Belanja','Transportasi','Gaji'])assert.equal(actual.amounts.get(cat)||0,monthly.filter(t=>t.type==='expense'&&t.category===cat).reduce((sum,t)=>sum+t.amount,0));
for(let i=0;i<6;i++){const from=i*5+1,to=i===5?31:(i+1)*5;const group=monthly.filter(t=>+t.date.slice(-2)>=from&&+t.date.slice(-2)<=to);assert.equal(actual.bars[i].inc,group.filter(t=>t.type==='income').reduce((n,t)=>n+t.amount,0));assert.equal(actual.bars[i].out,group.filter(t=>t.type==='expense').reduce((n,t)=>n+t.amount,0));}
const all=Array.from({length:10000},(_,i)=>i);assert.equal(pageOf(all,0).rows.length,30);assert.equal(pageOf(all,1).rows[0],30);assert.equal(pageOf(all,999).end,10000);assert.equal(pageOf([],0).start,0);assert.deepEqual(Array.from({length:pageOf(all,0).pages},(_,i)=>pageOf(all,i).rows).flat(),all);
console.log('PASS: monthly aggregates match reference calculations; 10,000 transactions remain accessible with 30 rows per page.');
