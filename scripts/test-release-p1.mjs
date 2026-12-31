import assert from 'node:assert/strict';
import {balances,validateWorkspace,mergeWorkspace,financialDay,transactionNotice} from '../lib/financial.ts';
import {summarizeMonth} from '../lib/dashboard-summary.ts';
import {notificationRules,defaults} from '../lib/notifications.ts';
import {csvCell,snapshotConfirmed,recoveryDraft,parseRecoveryDraft} from '../lib/release-data.ts';
const day='2026-12-29';
const a={id:'a',name:'A',initial:100000,type:'Bank',color:'#fff'};
const blank={accounts:[a],tx:[],goals:[],budgets:[],debts:[],assets:[],events:[],wish:[]};
const future={id:'future',name:'Gaji',type:'income',amount:100000,account:'a',category:'Gaji',date:'2027-01-01'};
const dated={...blank,tx:[future]};
assert(validateWorkspace(dated,blank,day)?.includes('Tanggal transaksi'));
assert.equal(validateWorkspace(dated,dated,day),null,'unchanged legacy preserved');
assert.equal(balances(dated,day).get('a'),100000);
assert.equal(balances(dated,'2027-01-01').get('a'),200000);
assert.equal(summarizeMonth(dated.tx,'2027-01',day).income,0);
assert.equal(financialDay(new Date('2026-12-28T17:00:00Z')),day);
const goal={...blank,goals:[{id:'g',name:'Dana cadangan',amount:80000,target:100000}]};
const tx={id:'e',name:'Belanja',type:'expense',category:'Belanja',amount:50000,account:'a',date:day};
const after={...goal,tx:[tx]};
assert.equal(validateWorkspace(after,goal,day),null,'actual expense remains recordable');
assert.equal(goal.goals[0].amount-balances(after,day).get('a'),30000);
assert(validateWorkspace({...after,goals:[{...goal.goals[0],amount:90000}]},after,day));
const ri={...blank,tx:[{...tx,date:'2026-12-01',amount:20000},{...tx,id:'e2',date:'2026-12-27',amount:30000},{...tx,id:'e3',date:'2026-12-28',amount:70000}]};
const weekly=notificationRules(ri,defaults,'2026-12-28').find(x=>x.kind==='weekly');
assert(weekly.body.includes('2026-12-21 – 2026-12-27'));
assert(weekly.body.includes('Rp30.000'));assert(!weekly.body.includes('Rp70.000'));
assert.equal(csvCell('=1+1'),'"\'=1+1"');
assert.equal(csvCell(' \t@SUM(A1)'),'"\' \t@SUM(A1)"');
assert.equal(csvCell('A,"B"'),'"A,""B"""');
assert.equal(csvCell(123),'"123"');
assert(snapshotConfirmed(JSON.stringify(blank),blank));
assert(!snapshotConfirmed(JSON.stringify(blank),after));
const raw=JSON.stringify(recoveryDraft('test-account',goal,after));
assert.equal(parseRecoveryDraft(raw,'other-account'),null);
assert.equal(parseRecoveryDraft('invalid','test-account'),null);
const recovered=parseRecoveryDraft(raw,'test-account');
assert.deepEqual(mergeWorkspace(recovered.base,recovered.local,goal,day),after);
assert.deepEqual(mergeWorkspace(recovered.base,recovered.local,after,day),after,'no double posting on repeat recovery');
const conflicting={...goal,tx:[{...tx,amount:1}]};
assert.equal(mergeWorkspace(recovered.base,recovered.local,conflicting,day),null);
console.log('P1: date cutoff, legacy data, savings gap, weekly report, CSV, server confirmation and account-bound recovery PASS');

// Confirmation messages are derived from acknowledged snapshots only.
const sample={...tx,id:'test-expense',amount:25000};
const sampleIncome={...sample,id:'test-income',type:'income'};
const sampleTransfer={...sample,id:'test-transfer',type:'transfer'};
for(const [before,confirmed,title,amount] of [
 [[],[sample],'Pengeluaran berhasil dicatat',25000],
 [[],[sampleIncome],'Pemasukan berhasil dicatat',25000],
 [[],[sampleTransfer],'Transfer berhasil dicatat',25000],
 [[sample],[{...sample,amount:30000}],'Transaksi berhasil diperbarui',30000],
 [[sample],[{...sample,detail:'Catatan baru'}],'Transaksi berhasil diperbarui',25000],
 [[sample],[],'Transaksi berhasil dihapus',undefined],
 [[sample],[sample],undefined,undefined],
 [[sample,sampleIncome],[sampleIncome,sample],undefined,undefined],
 [[],[sample,sampleIncome,sampleTransfer],'Transaksi berhasil disimpan',undefined],
 [[sample],[{...sample,name:'Nama baru'},sampleIncome],'Transaksi berhasil disimpan',undefined],
]){
 const notice=transactionNotice(before,confirmed);
 assert.equal(notice?.title,title);
 assert.equal(notice?.amount,amount);
}
assert.equal(transactionNotice([sample],[Object.fromEntries(Object.entries(sample).reverse())]),null,'property order is not a transaction change');
console.log('Transaction action feedback: 11 acknowledgement cases PASS');
