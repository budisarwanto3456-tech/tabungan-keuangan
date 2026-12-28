// Speech engines can return cumulative hypotheses as separate results (Android
// in particular). Merge only overlapping words, preferring the longer snapshot.
// Never delete distinct amounts or disjoint clauses: those still require review.
const key=(w:string)=>w.toLocaleLowerCase('id-ID').replace(/^[.,!?;:]+|[.,!?;:]+$/g,'').replace(/(\d)\.(?=\d{3}(?:\D|$))/g,'$1');
// Remove contiguous phrase echoes, never collapse a single repeated number.
function cleanSpeech(text:string){
 const words=text.trim().split(/\s+/).filter(Boolean);let echoed=false;
 for(let i=0;i<words.length;i++){
  if(i>0&&key(words[i])===key(words[i-1])&&/^(?:beli|bayar|catat|pakai|pake|dari|ke|via|untuk|eh|um)$/.test(key(words[i]))){words.splice(i,1);echoed=true;i--;continue}
  for(let n=Math.floor((words.length-i)/2);n>=2;n--){
   if(words.slice(i,i+n).every((w,j)=>key(w)===key(words[i+n+j]))){
    words.splice(i+n,n);echoed=true;i--;break;
   }
  }
 }
 return {text:words.join(' '),echoed};
}
function mergeResult(a:string,b:string):{text:string;uncertain:boolean}{
 const left=cleanSpeech(a).text.split(/\s+/).filter(Boolean),right=cleanSpeech(b).text.split(/\s+/).filter(Boolean);
 const l=left.map(key),r=right.map(key);
 const result=(text:string,uncertain=false)=>({text,uncertain});
 if(!left.length)return result(right.join(' '));if(!right.length)return result(left.join(' '));
 const prefix=(x:string[],y:string[])=>x.length<=y.length&&x.every((v,i)=>v===y[i]);
 if(prefix(l,r))return result(right.join(' '));
 if(prefix(r,l))return result(left.join(' '));
 for(let i=Math.min(l.length,r.length);i>0;i--){
  if(l.slice(-i).every((v,j)=>v===r[j]))return result([...left,...right.slice(i)].join(' '));
 }
 // A revised cumulative snapshot can insert/delete words in the middle.
 // Only prefer it when the common prefix and the preserved suffix establish
 // the same utterance. A revision is never eligible for silent auto-post.
 let head=0,tail=0;
 while(head<Math.min(l.length,r.length)&&l[head]===r[head])head++;
 while(tail<Math.min(l.length,r.length)-head&&l[l.length-1-tail]===r[r.length-1-tail])tail++;
 if(head>=2&&tail>=2&&head+tail>=Math.min(l.length,r.length)-2){
  const changed=[...l.slice(head,l.length-tail),...r.slice(head,r.length-tail)];
  if(!changed.some(w=>/\d|^(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|belas|puluh|ratus|ribu|juta|miliar|bri|bca|bni|bsi|mandiri|dana|ovo|gopay|cash|tunai)$/.test(w)))return result(right.join(' '),true);
 }
 return result([...left,...right].join(' '));
}
export function mergeSpeech(a:string,b:string):string{return mergeResult(a,b).text}
export function readSpeechResults(results:ArrayLike<{isFinal:boolean;0?:{transcript?:string;confidence?:number}}>) {
 let final='',partial='',confidence=1,uncertain=false;
 for(let i=0;i<results.length;i++){
  const item=results[i],a=item[0];if(!a)continue;
  const cleaned=cleanSpeech(String(a.transcript||''));const t=cleaned.text;if(!t)continue;uncertain||=cleaned.echoed;
  if(item.isFinal){if(final&&key(final)===key(t)&&/\d|\bribu\b|\bjuta\b/i.test(t))uncertain=true;const merged=mergeResult(final,t);final=merged.text;uncertain||=merged.uncertain;if(typeof a.confidence!=='number'||!Number.isFinite(a.confidence)||a.confidence<=0)uncertain=true;else confidence=Math.min(confidence,a.confidence)}
  else {const merged=mergeResult(partial,t);partial=merged.text;uncertain||=merged.uncertain;}
 }
 const merged=mergeResult(final,partial);const text=merged.text;uncertain||=merged.uncertain;
 // Interim segments that merely repeat already-final words are not additional text.
 return {final,partial:partial&&text!==final?partial:'',text,confidence,uncertain};
}

