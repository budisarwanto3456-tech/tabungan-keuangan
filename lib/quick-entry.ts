import {receiptAmount} from './receipt';
const units:Record<string,number>={nol:0,satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,sebelas:11};
function small(words:string[]):number|undefined{
 let n=0,t=0;for(const w of words){if(w in units)t+=units[w];else if(w==='seratus')t+=100;else if(w==='belas'&&t>1&&t<10)t+=10;else if(w==='puluh'&&t>0&&t<10)t*=10;else if(w==='ratus'&&t>0&&t<10){n+=t*100;t=0}else return}return n+t;
}
function spoken(s:string):number|undefined{
 let total=0,rest:string[]=[];for(const w of s.split(/\s+/)){if(w==='seribu'||w==='sejuta'){if(rest.length)return;total+=w==='seribu'?1000:1000000;continue}if(w==='ribu'||w==='juta'){const n=small(rest);if(!n)return;total+=n*(w==='ribu'?1000:1000000);rest=[]}else rest.push(w)}const tail=small(rest);if(tail===undefined)return;return total+tail;
}

// Normalize commonly spoken Indonesian bank names without altering transaction meaning.
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/(?<!\d)[.,]|[.,](?!\d)/g,' ').replace(/[^\p{L}\p{N}.,]+/gu,' ').replace(/\b(?:b\s+r\s+i|be\s+er\s+i|bri\s+mo|brimo)\b/g,'bri').replace(/\b(?:b\s+c\s+a|be\s+ce\s+a|my\s+bca|mybca)\b/g,'bca').replace(/\b(?:b\s+n\s+i|be\s+en\s+i|wondr)\b/g,'bni').replace(/\b(?:b\s+s\s+i|be\s+es\s+i)\b/g,'bsi').replace(/\b(?:go\s+pay)\b/g,'gopay').replace(/\b(?:shopee\s+pay)\b/g,'shopeepay').replace(/\b(?:livin)\b/g,'mandiri').replace(/\s+/g,' ').trim();
const aliases:Record<string,string[]>={bri:['bri','bank rakyat indonesia'],bca:['bca','bank central asia'],bni:['bni','bank negara indonesia'],bsi:['bsi','bank syariah indonesia'],mandiri:['mandiri'],btn:['btn'],cimb:['cimb','cimb niaga','octo mobile'],dana:['dana'],ovo:['ovo'],gopay:['gopay'],shopeepay:['shopeepay'],linkaja:['linkaja','link aja'],jago:['jago','bank jago'],seabank:['seabank','sea bank'],tunai:['tunai','cash','uang tunai']};
type QuickAccount={id:string;name:string;type:string};
const tokens=(s:string)=>' '+normalize(s)+' ';
const has=(s:string,w:string)=>tokens(s).includes(tokens(w));
export function quickAccount(hint:string|undefined,accounts:readonly QuickAccount[]):string|undefined{
 if(!hint)return;
 const h=normalize(hint).replace(/^bank\s+/,'');
 const exact=accounts.filter(a=>normalize(a.name).replace(/^bank\s+/,'')===h);
 const provider=Object.entries(aliases).find(([,names])=>names.some(n=>normalize(n)===h||normalize(n).replace(/^bank\s+/,'')===h));
 const candidates=provider?accounts.filter(a=>provider[0]==='tunai'?a.type==='Cash':provider[1].some(n=>has(a.name,n))):exact;
 return candidates.length===1?candidates[0].id:undefined;
}
function categoryFor(name:string,type:'income'|'expense'){
 if(type==='income')return /\bgaji\b/i.test(name)?'Gaji':/\bbonus\b/i.test(name)?'Bonus':/\bfreelance\b/i.test(name)?'Freelance':/\b(?:usaha|jualan)\b/i.test(name)?'Usaha':'Lainnya';
 return /\b(?:kopi|makan|minum|nasi|roti|ayam|teh|bakso|susu|snack|warung|resto|cafe|sprite|sprit|mineral)\b/i.test(name)?'Makanan & Minuman':/\b(?:bensin|parkir|tol|grab|ojek|transport|pertalite|pertamax)\b/i.test(name)?'Transportasi':/\b(?:listrik|internet|pulsa|pdam|tagihan|wifi)\b/i.test(name)?'Tagihan':/\b(?:obat|apotek|dokter|klinik)\b/i.test(name)?'Kesehatan':/\b(?:belanja|baju|sepatu)\b/i.test(name)?'Belanja':'Lainnya';
}
const numberWords='nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|seratus|seribu|sejuta|ribu|juta';
const amountPattern=new RegExp('(?:^|\\s)(?:rp\\.?\\s*)?(?:(\\d[\\d.,]*)(?:\\s*(ribu|rb|juta|jt))?|((?:'+numberWords+')(?:\\s+(?:'+numberWords+'))*))(?:\\s+rupiah)?(?=\\s|$)','gi');
export function parseQuickEntry(text:string){
 const s=normalize(text).replace(/[.,]+$/,'').replace(/\b(?:dua kali|koreksi|bukan|eh bukan)\b/g,' $& ');
 const matches=[...s.matchAll(amountPattern)];
 if(matches.length!==1)return null;
 const m=matches[0];let amount:number|undefined;
 if(m[1]){const factor=/^(ribu|rb)$/i.test(m[2]||'')?1000:m[2]?1000000:1;amount=factor>1&&/^\d+[.,]\d{1,2}$/.test(m[1])?Number(m[1].replace(',','.'))*factor:(receiptAmount(m[1])||0)*factor}
 else amount=spoken(m[3].toLowerCase());
 if(!amount||!Number.isSafeInteger(amount)||amount>1e12)return null;
 let name=(s.slice(0,m.index!)+ ' '+s.slice(m.index!+m[0].length)).replace(/\s+/g,' ').trim();
 const acc=name.match(/\b(?:pakai|pake|menggunakan|via|dengan|dari|ke|rekening)\s+(.+)$/i);
 const accountHint=acc?.[1].replace(/^rekening\s+/,'').trim();if(acc)name=name.slice(0,acc.index).trim();
 const reviewOnly=/\b(?:transfer|pindah|koreksi|bukan|atau|kemarin|besok|tanggal|belum|jangan|salah|dan|nanti)\b/i.test(s);
 const type:'income'|'expense'=/^(?:(?:tadi|hari ini|baru saja|catat)\s+)*(?:pemasukan|terima|gaji|dapat|pendapatan|uang masuk|bonus|freelance|jualan)\b/i.test(name)?'income':'expense';
 name=name.replace(/^(?:(?:tadi|hari ini|baru saja|catat)\s+)+/i,'').replace(/^(?:pemasukan|pengeluaran|uang masuk|uang keluar|beli|bayar)\s+/i,'').trim();
 if(!name||name.length>200||!/\p{L}/u.test(name))return null;
 name=name.charAt(0).toUpperCase()+name.slice(1);
 return {name,amount,type,accountHint,category:categoryFor(name,type),reviewOnly:reviewOnly||/^(?:beli|bayar|catat)$/i.test(name)};
}
export type QuickDraft=NonNullable<ReturnType<typeof parseQuickEntry>>;

// Parse a batch only when every amount belongs to a named item.
// A shared account is allowed only after the final amount; never borrow
// a source from one item and silently apply it to another.
export function parseQuickEntries(text:string):QuickDraft[]|null{
 const s=normalize(text).replace(/[.,]+$/,'');
 const matches=[...s.matchAll(amountPattern)];
 if(matches.length<=1){const d=parseQuickEntry(text);return d?[d]:null}
 if(matches.length>20||/\b(?:transfer|pindah|koreksi|bukan|atau|kemarin|besok|tanggal|belum|jangan|salah|nanti|total|subtotal|diskon|kembalian|masing masing|per buah|per pcs|kali|jumlah|qty)\b/i.test(s))return null;
 const last=matches.at(-1)!;
 const tail=s.slice(last.index!+last[0].length).trim();
 const source=tail.match(/^(?:pakai|pake|menggunakan|via|dengan|dari|ke|rekening)\s+(.+)$/i);
 if(tail&&!source)return null;
 if(source&&/\b(?:dan|sama|terus|lalu|atau|pakai|pake|menggunakan|via|dari|ke)\b/i.test(source[1]))return null;
 const result:QuickDraft[]=[];
 let cursor=0;
 let inherited:'income'|'expense'='expense';
 for(const m of matches){
  let label=s.slice(cursor,m.index!).trim().replace(/^(?:(?:dan|sama|terus|lalu|kemudian|serta|aku|saya)\s+)+/i,'');
  cursor=m.index!+m[0].length;
  if(!label||/\b(?:pakai|pake|menggunakan|via|dari|ke|rekening|dan|sama|terus|lalu|kemudian|serta|pcs|buah|unit)\b/i.test(label))return null;
  if(/^(?:(?:catat|tadi|hari ini|baru saja)\s+)*(?:pemasukan|terima|gaji|dapat|pendapatan|uang masuk|bonus|freelance|jualan)\b/i.test(label))inherited='income';
  else if(/^(?:(?:catat|tadi|hari ini|baru saja)\s+)*(?:pengeluaran|beli|bayar|uang keluar)\b/i.test(label))inherited='expense';
  const prefix=inherited==='income'&&!/^(?:pemasukan|terima|gaji|dapat|pendapatan|uang masuk|bonus|freelance|jualan)\b/i.test(label)?'pemasukan ':'';
  const draft=parseQuickEntry(prefix+label+' '+m[0].trim()+(source?' pakai '+source[1]:''));
  if(!draft||draft.reviewOnly||draft.type!==inherited)return null;
  result.push(draft);
 }
 // The recognizer sometimes repeats a finalized phrase. Do not double-charge.
 if(new Set(result.map(d=>d.type+'|'+d.name.toLowerCase()+'|'+d.amount)).size!==result.length)return null;
 return result;
}
