// Deterministic receipt parsing. Raw image and OCR text stay on device.
export function receiptAmount(raw:string):number|undefined{
 const cleaned=raw.trim().replace(/^rp\.?\s*/i,'');
 if(/\s/.test(cleaned)&&!/^\d{1,3}(?:[ \t]+\d{3})+(?:[.,]00)?$/.test(cleaned))return;
 const s=cleaned.replace(/\s/g,'');
 if(!/^\d[\d.,]*$/.test(s))return;
 let n:string;
 if(/[.,]\d{2}$/.test(s)){const i=s.length-3;const cents=s.slice(i+1);if(cents!=='00')return;const whole=s.slice(0,i),decimal=s[i];if(!/^\d+$/.test(whole)&&!(decimal===','?/^\d{1,3}(?:\.\d{3})+$/:/^\d{1,3}(?:,\d{3})+$/).test(whole))return;n=whole.replace(/[.,]/g,'');}
 else if(/^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(s)||/^\d+$/.test(s))n=s.replace(/[.,]/g,'');
 else return;
 const v=Number(n);return Number.isSafeInteger(v)&&v>0&&v<=1e12?v:undefined;
}
export function parseReceipt(text:string){
 text=text.normalize("NFKC").replace(/\u00a0/g," ").replace(/[：＝]/g,":");
 const lines=text.split(/\r?\n/).map(x=>x.trim().replace(/^[>|@*]+\s*/,'')).filter(Boolean);
 let amount:number|undefined;
 // Prefer exact total labels; exclude subtotal, cash, change, discount and tax.
 const candidates=lines.flatMap((rawLine,i)=>{
  const line=rawLine.replace(/^(?:T[O0]T[A4]L)\b/i,'TOTAL');
  if(!/^(?:grand\s*total|total\s*(?:bayar|dibayar|belanja|akhir|pembayaran|transaksi|tagihan|amount)?|(?:jumlah|jml\.?)\s*(?:bayar|pembayaran|transaksi|akhir|penarikan)|amount\s*(?:due|paid)|nominal\s*transaksi|tagihan)\b/i.test(line)||/subtotal|sub\s*total|total\s*(?:item|diskon|pajak|ppn|hemat|admin|biaya|fee)|kembali|change/i.test(line))return [];
  const tail=line.replace(/^(?:grand\s*total|total\s*(?:bayar|dibayar|belanja|akhir|pembayaran|transaksi|tagihan|amount)?|(?:jumlah|jml\.?)\s*(?:bayar|pembayaran|transaksi|akhir|penarikan)|amount\s*(?:due|paid)|nominal\s*transaksi|tagihan)\b/i,'').trim().replace(/^[:=]\s*/,'');
  const val=(tail||lines[i+1]||'').replace(/\s+[|:;.,_}\])—–-]+(?:\s+[|:;.,_}\])—–-]+)*\s*$/,'').trim();const match=val.match(/^(?:rp\.?\s*)?(\d[\d., \t]*?)(?:\s+[iIlLyY|:;.]{1,3}|[|:;])?\s*$/i);
  const parsed=match?receiptAmount(match[1]):undefined;
  return parsed!==undefined?[parsed]:/\d/.test(val)?[undefined]:[];
 });
 if(candidates.length&&candidates[0]!==undefined&&candidates.every(v=>v===candidates[0]))amount=candidates[0];
 // A damaged bank total label may still be followed by a sole rupiah value
 // before the reference and sender/destination blocks. Never use account numbers.
 if(amount===undefined&&!candidates.length&&/transaksi\s+berhasil|sumber\s+dana|bukti\s+transfer/i.test(text)){
  const end=lines.findIndex(l=>/^(?:no\.?\s*ref|nomor\s+referensi|sumber\s+dana|pengirim|tujuan)\b/i.test(l));
  const head=lines.slice(0,end<0?Math.min(10,lines.length):end);
  const values=head.flatMap(l=>{const m=l.match(/^rp\.?\s*([\d.,]+)\s*$/i);const n=m?receiptAmount(m[1]):undefined;return n?[n]:[]});
  if(values.length===1)amount=values[0];
 }

 let date:string|undefined;
 const dates=new Set<string>();
 const dateLines:string[]=[];
 const addDate=(y:number,mo:number,d:number)=>{
  const x=new Date(Date.UTC(y,mo-1,d));
  if(x.getUTCFullYear()===y&&x.getUTCMonth()===mo-1&&x.getUTCDate()===d)dates.add(x.toISOString().slice(0,10));else dates.add('invalid');
 };
 const monthNames:Record<string,number>={jan:1,januari:1,january:1,feb:2,februari:2,february:2,mar:3,maret:3,march:3,apr:4,april:4,mei:5,may:5,jun:6,juni:6,june:6,jul:7,juli:7,july:7,agu:8,ags:8,aug:8,agustus:8,august:8,sep:9,sept:9,september:9,okt:10,oct:10,oktober:10,october:10,nov:11,november:11,des:12,dec:12,desember:12,december:12};
 const year=(v:string)=>v.length===2?2000+Number(v):Number(v);
 for(const line of lines){
  if(/\b(?:expiry|expires|expired|kedaluwarsa|valid thru)\b/i.test(line))continue;
  let found=false;
  for(const m of line.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/g)){addDate(year(m[1]||m[6]),Number(m[2]||m[5]),Number(m[3]||m[4]));found=true;}
  for(const m of line.matchAll(/\b(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,.-]+(20\d{2}|\d{2})\b/g)){
   const mo=monthNames[m[2].toLowerCase()];if(mo){addDate(year(m[3]),mo,Number(m[1]));found=true;}
  }
  if(found)dateLines.push(line);
 }
 if(dates.size===1&&!dates.has('invalid'))date=[...dates][0];
 const dateUncertain=dates.size>0&&!date;
 const timePattern=/(?<![\d.,:/])([01]?\d|2[0-3])[:.]([0-5]\d)(?::([0-5]\d))?(?![\d.,:/])/g;
 const readTimes=(ss:string[])=>new Set(ss.flatMap(l=>[...l.replace(/\b(?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.](?:20\d{2}|\d{2}))\b/g,' ').replace(/(\b(?:waktu|jam|time)\s*[:=]?\s*)([01]\d|2[0-3])\s+([0-5]\d)(?:\s+([0-5]\d))?\b/gi,(_,label,h,m,sec)=>label+h+':'+m+(sec?':'+sec:'')).matchAll(timePattern)].map(m=>m[1].padStart(2,'0')+':'+m[2]+':'+(m[3]||'00'))));
 const explicitTimes=readTimes(lines.filter(l=>/\b(?:waktu|jam|time)\b/i.test(l)));
 const datedTimes=readTimes(dateLines);
 const times=explicitTimes.size?explicitTimes:datedTimes;
 const time=times.size===1?[...times][0]:undefined;
 const timeUncertain=times.size>1;
 const withdrawal=/\b(?:tarik\s*tunai|penarikan\s*tunai|cash\s*withdrawal|jml\.?\s*penarikan)\b/i.test(text);
 const qrPayment=/\b(?:payment\s*qr|pembayaran\s*qris|qris|qr\s*payment)\b/i.test(text);
 const digital=withdrawal||/\b(?:transfer|sumber dana|rekening pengirim|transaksi berhasil|transaksi gagal|transaksi tertunda)\b/i.test(text)&&!qrPayment;
 const sourceIndex=lines.findIndex(l=>/\b(?:sumber dana|rekening pengirim|pengirim)\b/i.test(l));
 const destIndex=lines.findIndex(l=>/\b(?:tujuan|penerima)\b/i.test(l));
 const institution=(part:string)=>(part.match(/\bBANK\s+(BRI|BCA|BSI|BNI|MANDIRI|CIMB NIAGA|BTN)\b/i)||part.match(/(?:^|\n)\s*(BRI|BCA|BSI|BNI|MANDIRI|CIMB NIAGA|BTN|DANA|OVO|GOPAY|SHOPEEPAY|LINKAJA)\s*(?:$|\n)/i))?.[1].toUpperCase();
 const issuer=lines.map(l=>l.match(/\b(?:issuer|penerbit)\s*[:=]?\s*(BRI|BCA|BSI|BNI|MANDIRI|CIMB NIAGA|BTN|DANA|OVO|GOPAY|SHOPEEPAY|LINKAJA)\b/i)?.[1]).find(Boolean)?.toUpperCase();
 const source=issuer||(withdrawal?text.match(/\b(?:tarik\s*tunai\s*\(?\s*|bank\s+)(BRI|BCA|BSI|BNI|MANDIRI|CIMB NIAGA|BTN)\b/i)?.[1].toUpperCase()||institution(lines.slice(0,5).join('\n')):digital&&sourceIndex>=0&&destIndex>sourceIndex?institution(lines.slice(sourceIndex+1,destIndex).join('\n')):undefined);
 const destination=digital&&destIndex>=0?institution(lines.slice(destIndex+1,destIndex+5).join('\n')):undefined;
 const explicitIncome=/\b(?:transfer masuk|dana masuk|uang masuk|penerimaan dana)\b/i.test(text);
 const explicitExpense=/\b(?:transfer keluar|dana keluar|uang keluar)\b/i.test(text);
 const outgoingMerchant=sourceIndex>=0&&destIndex>sourceIndex&&/\b(?:PT|CV|TOKO|MERCHANT|RESTO|APOTEK)\b/i.test(lines.slice(destIndex+1,destIndex+5).join(' '));
 const type:'expense'|'income'|'transfer'|undefined=withdrawal?'transfer':digital?(explicitIncome!==explicitExpense?(explicitIncome?'income':'expense'):outgoingMerchant?'expense':undefined):'expense';
 const card=/^bayar\s+cc\s+(?:rp\s*)?[1-9][\d.,]*/im.test(text);
 const cash=!card&&/^bayar\s+(?:rp\s*)?[1-9][\d.,]*(?:\s|$)/im.test(text)&&/^bayar\s+cc\s+0\b/im.test(text);
 const payment=withdrawal?'Tarik tunai':qrPayment?'QRIS':digital?(source?'Bank/e-wallet pengirim: '+source:undefined):card?'Non-tunai (CC)':cash?'Tunai':undefined;
 // Names and items must come from the recognized text, never from guesses.
 const metadata=/^(?:order summary\b|ordered items\b|payment method\b|table number\b|outlet location\b|jl\.?\s|jalan\b|alamat\b|telp\b|telepon\b|no\.?\s|npwp\b|kasir\b|cashier\b|customer\b|pelanggan\b|umum\b|member\b|tanggal\b|date\b|jam\b|struk\b|nota\b|invoice\b|receipt\b|terima kasih\b|transaksi\b|total\b|sub\s*total\b|bayar\b|cash\b|tunai\b|kembali\b|diskon\b|disc\b|poin\b|ppn\b|pajak\b|tax\b|qr\b|qris\b|barang\b|item\b|qty\b|harga\b|jumlah\b)/i;
 const tidy=(t:string)=>t.replace(/\s+/g,' ').trim();
 const merchantIndex=digital?-1:lines.slice(0,8).findIndex(l=>!metadata.test(l)&&/^[\p{L}][\p{L}\d &.'’()/-]{3,79}$/u.test(l)&&!/^\p{L}{0,3}\d+$/u.test(l));
 const outletIndex=lines.findIndex(l=>/\b(?:outlet\s*location|lokasi\s*outlet)\b/i.test(l));
 const outlet=outletIndex>=0?(lines[outletIndex].replace(/^.*?\b(?:outlet\s*location|lokasi\s*outlet)\s*[:=]?\s*/i,'')||lines[outletIndex+1]):undefined;
 const qrMerchant=qrPayment?lines.find(l=>/TOSERBA|SWAL\s*AYAN|SUPERMARKET|MINIMARKET/i.test(l)):undefined;
 const merchant=outlet?tidy(outlet):qrMerchant?tidy(qrMerchant):merchantIndex>=0?tidy(lines[merchantIndex]):undefined;
 const items:string[]=[];
 if(!digital){
  const stop=lines.findIndex(l=>/^(?:sub\s*total|grand\s*total|total(?:\s|$)|poin anda|jumlah bayar|bayar(?:\s|$))/i.test(l));
  const ordered=lines.findIndex(l=>/^ordered items$/i.test(l));
  const body=lines.slice(ordered>=0?ordered+1:merchantIndex+1,stop<0?lines.length:stop);
  for(let i=0;i<body.length;i++){
   const l=body[i],next=body[i+1]||'';
   if(metadata.test(l)||/^rp\.?\s*\d/i.test(l)||! /^(?:\d+\s*x\s+)?\p{L}/iu.test(l)||!/\p{L}{2}/u.test(l)||/\b\d{1,2}[/:.-]\d{1,2}[/:.-]\d{2,4}\b/.test(l))continue;
   const separate=/^\s*\d+(?:[.,]\d+)?\s*(?:pcs|pc|x|kg|unit|bks|btg|pak|buah|\*)\s*(?:x\s*)?\d/i.test(next)||(/^\d+\s*x\s+\p{L}/iu.test(l)&&/^rp\.?\s*\d[\d.,]*$/i.test(next));
   const priced=l.match(/^(.+?\p{L}[^\s]*.*?)\s+(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]00)?\s*$/iu);
   if(!separate&&!priced)continue;
   const name=tidy(separate?l:priced![1]).slice(0,100);
   if(name&&!items.includes(name))items.push(name);
   if(separate)i++;
   if(items.length===12)break;
  }
 }
 const content=[merchant,...items].filter(Boolean).join(' ');
 const food=/\b(?:tortilla|mineral[e]?|minuman|makanan|resto|kopi|coffee|cafe|kafe|snack|roti|nasi|mie|mi|ayam|susu|teh|biskuit|coklat|warung|bakso|sate|air minum)\b/i.test(content||text)||(!digital&&/\b(?:snack|tortilla|mineral[e]?|makanan|minuman|kopi|roti|nasi)\b/i.test(text));
 const category=withdrawal?'Transfer':digital?'Lainnya':/\b(?:apotek|farmasi|obat|klinik|rumah sakit)\b/i.test(content)?'Kesehatan':/\b(?:spbu|pertalite|pertamax|bensin|parkir|tol|tiket kereta)\b/i.test(content)?'Transportasi':/\b(?:listrik|pln|pdam|internet|pulsa|token)\b/i.test(content)?'Tagihan':food?'Makanan & Minuman':merchant||items.length?'Belanja':'Lainnya';
 const recipientIndex=digital&&destIndex>=0?destIndex+1:-1;
 const recipient=recipientIndex>=0?lines.slice(recipientIndex,recipientIndex+4).find(l=>/^[\p{L}][\p{L} .&'-]{4,79}$/u.test(l)&&!institution(l)&&!metadata.test(l)&&!/^\p{L}{1,3}$/u.test(l)):undefined;
 const name=withdrawal?'Tarik tunai'+(source?' '+source:''):digital?'Bukti transfer'+(source?' '+source:'')+(destination?' ke '+destination:''):merchant||'Belanja struk';
 const location=lines.find(l=>/^lokasi\s*:/i.test(l))?.replace(/^lokasi\s*:\s*/i,'');
 const detail=(withdrawal?(location?'ATM '+tidy(location):'Tarik tunai ATM'):digital?(recipient?'Tujuan: '+tidy(recipient):''):items.join(' · ')).slice(0,500);
 return {name,detail,items,amount,date,time,dateUncertain,timeUncertain,type,digital,withdrawal,source,destination,payment,recognized:!!(withdrawal||digital||merchant||outlet||qrPayment),blocked:/\b(?:transaksi gagal|transaksi tertunda|transfer gagal|belum berhasil|belum dibayar|unpaid|payment failed|pending)\b/i.test(text),category};
}

// Missing dates/times fall back to scan date/time, but conflicting dates are never guessed.
export type ReceiptDraft=ReturnType<typeof parseReceipt>;
export type ResolvedReceipt=ReceiptDraft & {dateSource?:'receipt'|'scan';timeSource?:'receipt'|'scan'};
export function resolveReceipt(draft:ReceiptDraft,today:string,scanTime:string):ResolvedReceipt{
 return {...draft,date:draft.date??(draft.dateUncertain?undefined:today),time:draft.time??scanTime,dateSource:draft.date?'receipt':'scan',timeSource:draft.time?'receipt':'scan'};
}
// Explicit review may bypass OCR confidence, never invalid or failed transactions.
export function reviewableReceipt(draft:ReceiptDraft,today:string):boolean{
 return !draft.blocked&&!draft.dateUncertain&&!draft.timeUncertain&&draft.recognized&&Number.isSafeInteger(draft.amount)&&draft.amount!>0&&draft.amount!<=1e12&&!!draft.date&&draft.date<=today;
}
export function automaticReceipt(draft:ReceiptDraft,confidence:number,today:string):boolean{
 return reviewableReceipt(draft,today)&&Number.isFinite(confidence)&&confidence>=70;
}
export function receiptExpense(draft:ResolvedReceipt,account:string,id:string,existing:ReadonlyArray<{name:string;type:string;amount:number;date:string;account:string;to?:string;time?:string}>,to?:string){
 if(draft.blocked||draft.dateUncertain||draft.timeUncertain||!account||!id||!draft.amount||!draft.date||!draft.type)return {error:'Nominal, tanggal, dan rekening wajib valid.'} as const;
 if(draft.type==='transfer'&&(!to||to===account))return {error:'Pilih rekening tujuan yang berbeda.'} as const;
 if(existing.some(t=>t.type===draft.type&&t.amount===draft.amount&&t.date===draft.date&&t.account===account&&(draft.type!=='transfer'||t.to===to)))return {error:'Transaksi dengan nominal, tanggal, jenis dan rekening sama sudah ada. Periksa transaksi sebelum mencatat ulang secara manual.'} as const;
 return {transaction:{id,name:draft.name,detail:draft.detail||undefined,type:draft.type,amount:draft.amount,date:draft.date,time:draft.time,dateSource:draft.dateSource,timeSource:draft.timeSource,category:draft.type==='transfer'?'Transfer':draft.type==='income'?'Lainnya':draft.category,account,...(draft.type==='transfer'?{to}:{})}} as const;
}

// Only auto-resolve to a uniquely identifiable account of the correct kind.
// Account IDs never come from OCR, and an unknown QRIS source is never guessed.
type ReceiptAccount={id:string;name:string;type:string};
const providerAliases:Record<string,string[]> = {
 BRI:['BRI','BRIMO','BANK RAKYAT INDONESIA'],BCA:['BCA','MYBCA','BANK CENTRAL ASIA'],
 BNI:['BNI','WONDR','WONDR BY BNI','BANK NEGARA INDONESIA'],BSI:['BSI','BANK SYARIAH INDONESIA'],
 MANDIRI:['MANDIRI','LIVIN'],BTN:['BTN','BANK TABUNGAN NEGARA'],'CIMB NIAGA':['CIMB NIAGA','CIMB','OCTO MOBILE'],
 DANA:['DANA'],OVO:['OVO'],GOPAY:['GOPAY','GO PAY'],SHOPEEPAY:['SHOPEEPAY','SHOPEE PAY'],LINKAJA:['LINKAJA','LINK AJA']
};
const walletProviders=new Set(['DANA','OVO','GOPAY','SHOPEEPAY','LINKAJA']);
const normalizeAccount=(s:string)=>' '+s.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()+' ';
export function receiptAccounts(draft:Pick<ReceiptDraft,'type'|'source'|'destination'|'payment'|'withdrawal'>,accounts:readonly ReceiptAccount[]){
 const provider=draft.type==='income'?draft.destination:draft.source;
 const cash=accounts.filter(a=>a.type==='Cash');
 const candidates=provider&&providerAliases[provider]?accounts.filter(a=>{
  const kind=walletProviders.has(provider)?'E-wallet':'Bank';
  if(a.type!==kind)return false;
  const name=normalizeAccount(a.name);
  const found=Object.entries(providerAliases).filter(([key,aliases])=>(walletProviders.has(key)?'E-wallet':'Bank')===kind&&aliases.some(alias=>name.includes(normalizeAccount(alias)))).map(([key])=>key);
  return found.length===1&&found[0]===provider;
 }):!provider&&draft.payment==='Tunai'&&draft.type!=='transfer'?cash:[];
 const source=candidates.length===1?candidates[0].id:undefined;
 const target=draft.type==='transfer'&&draft.withdrawal&&cash.length===1?cash[0].id:undefined;
 return {source,target,candidates,cash,ready:!!(draft.type&&source&&(draft.type!=='transfer'||(target&&target!==source)))};
}

