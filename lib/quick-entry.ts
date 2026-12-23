import {receiptAmount} from './receipt';
const units:Record<string,number>={nol:0,satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,sebelas:11};
function small(words:string[]):number|undefined{
 let n=0,t=0;for(const w of words){if(w in units)t+=units[w];else if(w==='seratus')t+=100;else if(w==='belas'&&t>1&&t<10)t+=10;else if(w==='puluh'&&t>0&&t<10)t*=10;else if(w==='ratus'&&t>0&&t<10){n+=t*100;t=0}else return}return n+t;
}
function spoken(s:string):number|undefined{
 let total=0,rest:string[]=[];for(const w of s.split(/\s+/)){if(w==='seribu'||w==='sejuta'){if(rest.length)return;total+=w==='seribu'?1000:1000000;continue}if(w==='ribu'||w==='juta'){const n=small(rest);if(!n)return;total+=n*(w==='ribu'?1000:1000000);rest=[]}else rest.push(w)}const tail=small(rest);if(tail===undefined)return;return total+tail;
}
export function parseQuickEntry(text:string){
 const s=text.trim().replace(/\s+rupiah[.!]?$/i,'').replace(/[.!?]$/,'').trim();
 const numeric=s.match(/(?:^|\s)(?:rp\s*)?(\d[\d.,]*)(?:\s*(ribu|rb|juta|jt))?\s*$/i);
 const words=s.match(/(?:^|\s)((?:(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|seratus|seribu|sejuta|ribu|juta)\s+)*(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|seratus|seribu|sejuta|ribu|juta))$/i);
 let amount:number|undefined;let name=s;
 if(numeric){const factor=/^(ribu|rb)$/i.test(numeric[2]||'')?1000:numeric[2]?1000000:1;const raw=numeric[1];amount=factor>1&&/^\d+[.,]\d{1,2}$/.test(raw)?Number(raw.replace(',','.'))*factor:(receiptAmount(raw)||0)*factor;name=s.slice(0,numeric.index).trim()}
 else if(words){amount=spoken(words[1].toLowerCase());name=s.slice(0,words.index).trim()}
 if(!amount||!Number.isSafeInteger(amount)||amount>1e12)return null;
 const type=/^(?:pemasukan|terima|gaji|dapat|pendapatan|uang masuk)\b/i.test(name)?'income':'expense';
 name=name.replace(/^(?:pemasukan|pengeluaran|uang masuk|uang keluar)\s+/i,'');
 return {name:name||'Catatan cepat',amount,type} as const;
}
