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
  if(!/^(?:grand\s*total|total\s*(?:bayar|belanja|akhir|pembayaran|transaksi|amount)?|jumlah\s*(?:bayar|akhir)|amount\s*due|tagihan)\b/i.test(line)||/subtotal|sub\s*total|total\s*(?:item|diskon|pajak|ppn|hemat)|kembali|change/i.test(line))return [];
  const tail=line.replace(/^(?:grand\s*total|total\s*(?:bayar|belanja|akhir|pembayaran|transaksi|amount)?|jumlah\s*(?:bayar|akhir)|amount\s*due|tagihan)\b/i,'').trim().replace(/^[:=]\s*/,'');
  const val=tail||lines[i+1]||'';const match=val.match(/^(?:rp\.?\s*)?([\d.,]+?)(?:\s+[iIlL|:;.]|[|:;])?\s*$/i);
  const parsed=match?receiptAmount(match[1]):undefined;
  return [parsed];
 });
 if(candidates.length&&candidates[0]!==undefined&&candidates.every(v=>v===candidates[0]))amount=candidates[0];
 // A damaged bank total label may still be followed by a sole rupiah value
 // before the reference and sender/destination blocks. Never use account numbers.
 if(amount===undefined&&!candidates.some(v=>v!==undefined)&&/transaksi\s+berhasil|sumber\s+dana|bukti\s+transfer/i.test(text)){
  const end=lines.findIndex(l=>/^(?:no\.?\s*ref|nomor\s+referensi|sumber\s+dana|pengirim|tujuan)\b/i.test(l));
  const head=lines.slice(0,end<0?Math.min(10,lines.length):end);
  const values=head.flatMap(l=>{const m=l.match(/^rp\.?\s*([\d.,]+)\s*$/i);const n=m?receiptAmount(m[1]):undefined;return n?[n]:[]});
  if(values.length===1)amount=values[0];
 }

 let date:string|undefined;
 const dates=new Set<string>();
 const addDate=(y:number,mo:number,d:number)=>{
  const x=new Date(Date.UTC(y,mo-1,d));
  if(x.getUTCFullYear()===y&&x.getUTCMonth()===mo-1&&x.getUTCDate()===d)dates.add(x.toISOString().slice(0,10));else dates.add('invalid');
 };
 for(const m of text.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/g))addDate(Number(m[1]||m[6]),Number(m[2]||m[5]),Number(m[3]||m[4]));
 const months=['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];
 for(const m of text.matchAll(/\b(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(20\d{2})\b/gi))addDate(Number(m[3]),months.indexOf(m[2].toLowerCase())+1,Number(m[1]));
 if(dates.size===1&&!dates.has('invalid'))date=[...dates][0];
 const digital=/\b(?:transfer|sumber dana|rekening pengirim|transaksi berhasil|transaksi gagal|transaksi tertunda)\b/i.test(text);
 const sourceIndex=lines.findIndex(l=>/\b(?:sumber dana|rekening pengirim|pengirim)\b/i.test(l));
 const destIndex=lines.findIndex(l=>/\b(?:tujuan|penerima)\b/i.test(l));
 const institution=(part:string)=>(part.match(/\bBANK\s+(BRI|BCA|BSI|BNI|MANDIRI|CIMB NIAGA|BTN)\b/i)||part.match(/(?:^|\n)\s*(BRI|BCA|BSI|BNI|MANDIRI|CIMB NIAGA|BTN|DANA|OVO|GOPAY|SHOPEEPAY|LINKAJA)\s*(?:$|\n)/i))?.[1].toUpperCase();
 const source=digital&&sourceIndex>=0&&destIndex>sourceIndex?institution(lines.slice(sourceIndex+1,destIndex).join('\n')):undefined;
 const destination=digital&&destIndex>=0?institution(lines.slice(destIndex+1,destIndex+5).join('\n')):undefined;
 const explicitIncome=/\b(?:transfer masuk|dana masuk|uang masuk|penerimaan dana)\b/i.test(text);
 const explicitExpense=/\b(?:transfer keluar|dana keluar|uang keluar)\b/i.test(text);
 const type:'expense'|'income'|undefined=digital?(explicitIncome!==explicitExpense?(explicitIncome?'income':'expense'):undefined):'expense';
 const food=/\b(?:tortilla|mineral[e]?|minuman|makanan|resto|kopi|cafe|kafe|snack|roti|nasi)\b/i.test(text);
 const card=/^bayar\s+cc\s+(?:rp\s*)?[1-9][\d.,]*/im.test(text);
 const cash=!card&&/^bayar\s+(?:rp\s*)?[1-9][\d.,]*(?:\s|$)/im.test(text)&&/^bayar\s+cc\s+0\b/im.test(text);
 const payment=digital?(source?'Bank/e-wallet pengirim: '+source:undefined):card?'Non-tunai (CC)':cash?'Tunai':undefined;
 const merchant=lines.slice(0,8).find(l=>/^[A-Z][A-Z &.'-]{5,79}$/.test(l)&&l.split(/\s+/).length>=2&&!/^(?:JL|JALAN|TOTAL|SUB TOTAL|TERIMA KASIH|TRANSAKSI|STRUK|NOTA)\b/i.test(l));
 const name=digital?'Bukti transfer'+(source?' '+source:'')+(destination?' ke '+destination:''):merchant||'Belanja struk';
 return {name,amount,date,type,digital,source,destination,payment,blocked:/\b(?:transaksi gagal|transaksi tertunda|transfer gagal|belum berhasil|pending)\b/i.test(text),category:!digital&&food?'Makanan & Minuman':'Lainnya'};
}

// Only an unambiguous, reliable OCR result is eligible for automatic posting.
// An incomplete scan remains a manual draft; never invent its date or amount.
export type ReceiptDraft=ReturnType<typeof parseReceipt>;
export function automaticReceipt(draft:ReceiptDraft,confidence:number,today:string):boolean{
 return !draft.blocked&&Number.isFinite(confidence)&&confidence>=85&&Number.isSafeInteger(draft.amount)&&draft.amount!>0&&!!draft.date&&draft.date<=today;
}
export function receiptExpense(draft:ReceiptDraft,account:string,id:string,existing:ReadonlyArray<{name:string;type:string;amount:number;date:string;account:string}>){
 if(!account||!id||!draft.amount||!draft.date||!draft.type)return {error:'Nominal, tanggal, dan rekening wajib valid.'} as const;
 if(existing.some(t=>t.type===draft.type&&t.amount===draft.amount&&t.date===draft.date&&t.account===account))return {error:'Transaksi dengan nominal, tanggal, jenis dan rekening sama sudah ada. Periksa transaksi sebelum mencatat ulang secara manual.'} as const;
 return {transaction:{id,name:draft.name,type:draft.type,amount:draft.amount,date:draft.date,category:draft.type==='income'?'Lainnya':draft.category,account}} as const;
}
