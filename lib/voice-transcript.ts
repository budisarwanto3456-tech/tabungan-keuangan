// Speech engines can return cumulative hypotheses as separate results (Android
// in particular). Merge only overlapping words, preferring the longer snapshot.
// Never delete distinct amounts or disjoint clauses: those still require review.
export function mergeSpeech(a:string,b:string):string {
 const left=a.trim().split(/\s+/).filter(Boolean),right=b.trim().split(/\s+/).filter(Boolean);
 const key=(w:string)=>w.toLocaleLowerCase('id-ID').replace(/^[.,!?;:]+|[.,!?;:]+$/g,'').replace(/(\d)\.(?=\d{3}(?:\D|$))/g,'$1');
 const l=left.map(key),r=right.map(key);
 if(!left.length)return right.join(' ');if(!right.length)return left.join(' ');
 const prefix=(x:string[],y:string[])=>x.length<=y.length&&x.every((v,i)=>v===y[i]);
 if(prefix(l,r))return right.join(' ');
 if(prefix(r,l))return left.join(' ');
 for(let i=Math.min(l.length,r.length);i>0;i--){
  if(l.slice(-i).every((v,j)=>v===r[j]))return [...left,...right.slice(i)].join(' ');
 }
 return [...left,...right].join(' ');
}
export function readSpeechResults(results:ArrayLike<{isFinal:boolean;0?:{transcript?:string;confidence?:number}}>) {
 let final='',partial='',confidence=1,uncertain=false;
 for(let i=0;i<results.length;i++){
  const item=results[i],a=item[0];if(!a)continue;
  const t=String(a.transcript||'').trim();if(!t)continue;
  if(item.isFinal){final=mergeSpeech(final,t);if(typeof a.confidence!=='number'||!Number.isFinite(a.confidence)||a.confidence<=0)uncertain=true;else confidence=Math.min(confidence,a.confidence)}
  else partial=mergeSpeech(partial,t);
 }
 const text=mergeSpeech(final,partial);
 // Interim segments that merely repeat already-final words are not additional text.
 return {final,partial:partial&&text!==final?partial:'',text,confidence,uncertain};
}
