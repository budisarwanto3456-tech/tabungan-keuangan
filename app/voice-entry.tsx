'use client';
import {useEffect,useRef,useState} from 'react';
import {Mic,Square,Check,AudioLines,Keyboard,AlertCircle,ClipboardPaste} from 'lucide-react';
import {parseQuickEntries,quickAccount,type QuickDraft} from '../lib/quick-entry';
import {mergeSpeech as merge,readSpeechResults} from '../lib/voice-transcript';
type Account={id:string;name:string;type:string};
type Props={accounts:Account[];onRecord:(d:QuickDraft[],account:string)=>string|null;onDraft:(d:QuickDraft,account?:string)=>void};
const IDLE=4000,MAX=120000,CONFIDENCE=.65;
type Session={active:boolean;rec:any;final:string;partial:string;confidence:number;uncertain:boolean;talking:boolean;idle:number;limit:number;fallback:number;closing:boolean;done:boolean};
const stopTimers=(s:Session)=>{[s.idle,s.limit,s.fallback].forEach(clearTimeout)};
export default function VoiceEntry(props:Props){
 const [text,setText]=useState(''),[listening,setListening]=useState(false),[supported,setSupported]=useState(false),[message,setMessage]=useState(''),[seconds,setSeconds]=useState(0),[interim,setInterim]=useState(''),[account,setAccount]=useState('');
 const current=useRef<Session|null>(null),latest=useRef(props),alive=useRef(true),posting=useRef(false);latest.current=props;
 useEffect(()=>{alive.current=true;const w=window as any;setSupported(!!(w.SpeechRecognition||w.webkitSpeechRecognition));return()=>{alive.current=false;const s=current.current;if(s){s.active=false;s.done=true;stopTimers(s);try{s.rec?.abort()}catch{}current.current=null}}},[]);
 useEffect(()=>{if(!listening)return;const id=window.setInterval(()=>setSeconds(n=>n+1),1000);return()=>clearInterval(id)},[listening]);
 function post(d:QuickDraft[],id:string){if(posting.current)return;posting.current=true;const error=latest.current.onRecord(d,id);if(error){posting.current=false;setMessage(error)}}
 function finish(s:Session,auto:boolean,reason?:string){
  if(s.done||!alive.current||current.current!==s)return;s.done=true;s.active=false;stopTimers(s);current.current=null;setListening(false);setInterim('');
  const transcript=merge(s.final,s.partial)||'';setText(transcript);
  const d=parseQuickEntries(transcript),id=d&&quickAccount(d[0].accountHint,latest.current.accounts);setAccount(id||'');
  if(auto&&d&&id&&d.every(x=>!x.reviewOnly)&&!s.partial&&!s.uncertain&&s.confidence>=CONFIDENCE){post(d,id);return}
  setMessage(reason||(!transcript?'Belum ada suara yang terbaca. Coba lagi.':!d?'Nama, nominal, atau rekening belum jelas. Edit teks agar setiap item memiliki nominal dan satu rekening di akhir.':!id?'Pilih rekening yang benar sebelum mencatat.':'Periksa hasil suara sebelum mencatat.'));
 }
 function close(s:Session,auto=true){
  if(s.done||s.closing)return;s.closing=true;s.active=false;clearTimeout(s.idle);clearTimeout(s.limit);
  if(!s.rec){finish(s,auto);return}
  s.fallback=window.setTimeout(()=>{finish(s,false);try{s.rec?.abort()}catch{}},1800);
  try{s.rec.stop()}catch{finish(s,false);return}
 }
 function schedule(s:Session){clearTimeout(s.idle);if(s.active&&!s.talking)s.idle=window.setTimeout(()=>close(s),IDLE)}
 function start(){
  if(current.current||posting.current)return;
  const w=window as any,R=w.SpeechRecognition||w.webkitSpeechRecognition;
  if(!R){setMessage('Browser belum mendukung pengenalan suara. Gunakan teks.');return}
  setMessage('');setSeconds(0);setText('');setInterim('');setAccount('');setListening(true);
  const s:Session={active:true,rec:null,final:'',partial:'',confidence:1,uncertain:false,talking:false,idle:0,limit:0,fallback:0,closing:false,done:false};current.current=s;
  const valid=()=>alive.current&&current.current===s&&!s.done;
  function connect(){
   if(!valid()||!s.active)return;
   const r=new R();s.rec=r;r.lang='id-ID';r.interimResults=true;r.continuous=true;r.maxAlternatives=1;
   let cycleFinal='',cyclePartial='',cycleConfidence=1,cycleUncertain=false;
   let fatal=false,reason='',speechEnded=false;
   const live=()=>valid()&&s.rec===r;
   const update=()=>{if(live()){setText(merge(cycleFinal,cyclePartial));setInterim(cyclePartial)}};
   r.onspeechstart=()=>{if(!live()||!s.active)return;speechEnded=false;s.talking=true;clearTimeout(s.idle);s.idle=0};
   r.onspeechend=()=>{if(!live()||!s.active)return;speechEnded=true;s.talking=false;schedule(s)};
   r.onsoundend=()=>{if(!live()||!s.active||!s.talking)return;speechEnded=true;s.talking=false;schedule(s)};
   r.onresult=(e:any)=>{if(!live())return;
    const previous=merge(s.final,s.partial),snapshot=readSpeechResults(e.results);
    cycleFinal=snapshot.final;cyclePartial=snapshot.partial;cycleConfidence=snapshot.confidence;cycleUncertain=snapshot.uncertain;
    s.final=cycleFinal;s.partial=cyclePartial;s.confidence=cycleConfidence;s.uncertain=cycleUncertain;update();
    // Unchanged interim callbacks must not postpone the silence timeout.
    if(!speechEnded&&merge(s.final,s.partial)!==previous)schedule(s);
   };
   r.onerror=(e:any)=>{if(!live()||s.closing)return;if(e.error==='no-speech'||e.error==='aborted')return;fatal=true;s.active=false;reason=e.error==='not-allowed'||e.error==='service-not-allowed'?'Izinkan mikrofon melalui pengaturan browser.':'Layanan suara terputus. Periksa teks atau coba lagi.';setMessage(reason);s.fallback=window.setTimeout(()=>finish(s,false,reason),1500);try{r.abort()}catch{}};
   r.onend=()=>{if(!live())return;s.rec=null;s.talking=false;s.final=cycleFinal;s.confidence=Math.min(s.confidence,cycleConfidence);s.uncertain||=cycleUncertain;
    if(cyclePartial){s.final=merge(s.final,cyclePartial);s.uncertain=true}s.partial='';setText(s.final);setInterim('');
    // One microphone gesture = one session. Never restart a browser session
    // automatically: it can replay the previous utterance as a new result.
    finish(s,!fatal,reason);
   };
   try{r.start()}catch{fatal=true;s.active=false;finish(s,false)}
  }
  schedule(s);s.limit=window.setTimeout(()=>close(s),MAX);connect();
 }
 const drafts=parseQuickEntries(text),draft=drafts?.[0],detected=draft&&quickAccount(draft.accountHint,props.accounts);
 const selected=account||detected||'';
 const editText=(t:string)=>{setText(t);setAccount('');setMessage('');posting.current=false};
 return <section className="card voice-card"><div className="scan-title"><div className="scan-symbol"><AudioLines size={24}/></div><div><h3>Catat dengan suara</h3><p>Ucapkan beberapa item, nominal, dan rekening</p></div></div>
 <div className={'voice-stage '+(listening?'listening':'')}><button type="button" className="voice-mic" disabled={!supported&&!listening} onClick={()=>listening?current.current&&close(current.current):start()} aria-label={listening?'Selesaikan rekaman':'Mulai catat suara'}>{listening?<Square size={27}/>:<Mic size={33}/>}</button>
 <div className="voice-wave" aria-hidden="true">{Array.from({length:13},(_,i)=><i key={i} style={{'--i':i} as React.CSSProperties}/>)}</div><strong>{listening?'Sedang mendengarkan · '+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'):supported?'Ketuk mikrofon untuk mulai':'Gunakan pencatatan teks'}</strong><small>{listening?(interim?'Membaca ucapan…':'Berhenti otomatis setelah 4 detik tanpa suara'):'Contoh: kopi 32.500, roti 14.000, Sprite 14.000 dari BRI'}</small></div>
 <label className="voice-input"><span><Keyboard size={16}/> Teks transaksi</span><textarea rows={3} value={text} disabled={listening} placeholder="Contoh: kopi 32.500, roti 14.000, Sprite 14.000 dari BRI" onChange={e=>editText(e.target.value)}/></label>
 <button type="button" className="btn voice-paste" disabled={listening} onClick={async()=>{try{editText(await navigator.clipboard.readText())}catch{setMessage('Tempel teks langsung di kotak transaksi.')}}}><ClipboardPaste size={17}/> Tempel teks</button>
 {drafts&&draft&&<>{drafts.map((item,i)=><div className="voice-summary" key={i}><div><small>{item.type==='income'?'Pemasukan':'Pengeluaran'} · {item.category}</small><strong>{item.name}</strong></div><b>Rp{item.amount.toLocaleString('id-ID')}</b></div>)}{drafts.length>1&&<div className="voice-summary"><strong>{drafts.length} transaksi</strong><b>Rp{drafts.reduce((sum,item)=>sum+item.amount,0).toLocaleString('id-ID')}</b></div>}<label>Rekening<select value={selected} disabled={listening} onChange={e=>setAccount(e.target.value)}><option value="">Pilih rekening</option>{props.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></>}
 {message&&<div className="scan-alert" role="status"><AlertCircle size={17}/><span>{message}</span></div>}
 <button className="btn primary scan-main" disabled={listening||!draft||!selected} onClick={()=>{if(draft&&drafts&&selected){if(draft.reviewOnly)props.onDraft(draft,selected);else post(drafts,selected)}}}><Check size={19}/> {draft?.reviewOnly?'Periksa transaksi':drafts&&drafts.length>1?'Catat '+drafts.length+' transaksi':'Catat transaksi'}</button>
 <p className="note">Suara yang jelas dengan nominal dan rekening unik langsung dicatat. Jika ragu, Finora meminta pemeriksaan. Pengenalan suara dapat diproses oleh layanan browser.</p></section>
}

