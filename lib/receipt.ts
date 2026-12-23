// Local parsing only. Ambiguous fields require manual review; no receipt upload.
export function receiptAmount(raw:string):number|undefined{
 const s=raw.replace(/\s/g,'').replace(/^rp/i,'');
 if(!/^\d[\d.,]*$/.test(s))return;
 let n:string;
 if(/[.,]\d{2}$/.test(s)){const i=s.length-3;const cents=s.slice(i+1);if(cents!=='00')return;const whole=s.slice(0,i),decimal=s[i];if(!/^\d+$/.test(whole)&&!(decimal===','?/^\d{1,3}(?:\.\d{3})+$/:/^\d{1,3}(?:,\d{3})+$/).test(whole))return;n=whole.replace(/[.,]/g,'');}
 else if(/^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(s)||/^\d+$/.test(s))n=s.replace(/[.,]/g,'');
 else return;
 const v=Number(n);return Number.isSafeInteger(v)&&v>0&&v<=1e12?v:undefined;
}
export function parseReceipt(text:string){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 let amount:number|undefined;
 // Prefer exact total labels; exclude subtotal, cash, change, discount and tax.
 const candidates=lines.flatMap((line,i)=>{
  if(!/^(?:grand\s*total|total\s*(?:bayar|belanja|akhir|pembayaran|amount)?|jumlah\s*(?:bayar|akhir)|amount\s*due|tagihan)\b/i.test(line)||/subtotal|sub\s*total|total\s*(?:item|diskon|pajak|ppn|hemat)|kembali|change/i.test(line))return [];
  const tail=line.replace(/^(?:grand\s*total|total\s*(?:bayar|belanja|akhir|pembayaran|amount)?|jumlah\s*(?:bayar|akhir)|amount\s*due|tagihan)\b/i,'').trim().replace(/^[:=]\s*/,'');
  const val=tail||lines[i+1]||'';const match=val.match(/^(?:rp\.?\s*)?([\d.,]+)\s*$/i);
  const parsed=match?receiptAmount(match[1]):undefined;
  return [parsed];
 });
 if(candidates.length&&candidates[0]!==undefined&&candidates.every(v=>v===candidates[0]))amount=candidates[0];
 let date:string|undefined;
 const dates=new Set<string>();
 for(const m of text.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/g)){
  const y=Number(m[1]||m[6]),mo=Number(m[2]||m[5]),d=Number(m[3]||m[4]);const x=new Date(Date.UTC(y,mo-1,d));
  if(x.getUTCFullYear()===y&&x.getUTCMonth()===mo-1&&x.getUTCDate()===d)dates.add(x.toISOString().slice(0,10));else dates.add('invalid');
 }
 if(dates.size===1&&!dates.has('invalid'))date=[...dates][0];
 return {name:'Belanja struk',amount,date};
}

// Only an unambiguous, reliable OCR result is eligible for automatic posting.
// An incomplete scan remains a manual draft; never invent its date or amount.
export type ReceiptDraft=ReturnType<typeof parseReceipt>;
export function automaticReceipt(draft:ReceiptDraft,confidence:number,today:string):boolean{
 return Number.isFinite(confidence)&&confidence>=85&&Number.isSafeInteger(draft.amount)&&draft.amount!>0&&!!draft.date&&draft.date<=today;
}
export function receiptExpense(draft:ReceiptDraft,account:string,id:string,existing:ReadonlyArray<{name:string;type:string;amount:number;date:string;account:string}>){
 if(!account||!id||!draft.amount||!draft.date)return {error:'Nominal, tanggal, dan rekening wajib valid.'} as const;
 if(existing.some(t=>t.type==='expense'&&t.name===draft.name&&t.amount===draft.amount&&t.date===draft.date&&t.account===account))return {error:'Pengeluaran struk serupa sudah ada. Periksa transaksi sebelum mencatat ulang secara manual.'} as const;
 return {transaction:{id,name:draft.name,type:'expense' as const,amount:draft.amount,date:draft.date,category:'Lainnya',account}} as const;
}
