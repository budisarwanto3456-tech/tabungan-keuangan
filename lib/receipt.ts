// Local parsing only. The user must confirm every field; no receipt upload.
export function receiptAmount(raw:string):number|undefined{
 const s=raw.replace(/\s/g,'').replace(/^rp/i,'');
 if(!/^\d[\d.,]*$/.test(s))return;
 let n:string;
 if(/[.,]\d{2}$/.test(s)){const i=s.length-3;const cents=s.slice(i+1);if(cents!=='00')return;n=s.slice(0,i).replace(/[.,]/g,'');}
 else if(/^\d{1,3}([.,]\d{3})+$/.test(s)||/^\d+$/.test(s))n=s.replace(/[.,]/g,'');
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
  return parsed?[parsed]:[];
 });
 if(candidates.length&&candidates.every(v=>v===candidates[0]))amount=candidates[0];
 let date:string|undefined;
 const m=text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)||text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
 if(m){const y=m[1].length===4?+m[1]:+m[3];const mo=+m[2];const d=m[1].length===4?+m[3]:+m[1];const x=new Date(Date.UTC(y,mo-1,d));if(x.getUTCFullYear()===y&&x.getUTCMonth()===mo-1&&x.getUTCDate()===d)date=x.toISOString().slice(0,10)}
 return {name:'Belanja struk',amount,date};
}
