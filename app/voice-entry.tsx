'use client';
import {useEffect,useRef,useState} from 'react';
import {Mic,Square,Check,AudioLines,Keyboard,AlertCircle} from 'lucide-react';
import {parseQuickEntry} from '../lib/quick-entry';
type Draft=NonNullable<ReturnType<typeof parseQuickEntry>>;
export default function VoiceEntry({onDraft}:{onDraft:(d:Draft)=>void}){
 const [text,setText]=useState(''),[listening,setListening]=useState(false),[supported,setSupported]=useState(false),[message,setMessage]=useState(''),[seconds,setSeconds]=useState(0),[interim,setInterim]=useState('');
 const recognition=useRef<any>(null),alive=useRef(true),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{alive.current=true;const w=window as any;setSupported(!!(w.SpeechRecognition||w.webkitSpeechRecognition));return()=>{alive.current=false;try{recognition.current?.abort()}catch{}if(timer.current)clearTimeout(timer.current)}},[]);
 useEffect(()=>{if(!listening)return;const id=setInterval(()=>setSeconds(n=>n+1),1000);return()=>clearInterval(id)},[listening]);
 function stop(){try{recognition.current?.stop()}catch{}}
 function start(){
  if(recognition.current)return;setMessage('');setSeconds(0);setInterim('');
  const w=window as any;const R=w.SpeechRecognition||w.webkitSpeechRecognition;if(!R){setMessage('Browser ini belum mendukung catat suara. Gunakan teks.');return}
  const r=new R();recognition.current=r;r.lang='id-ID';r.interimResults=true;r.continuous=true;
  let final='';
  r.onstart=()=>{if(alive.current){setListening(true);timer.current=setTimeout(()=>{try{r.stop()}catch{}},30000)}};
  r.onresult=(e:any)=>{if(!alive.current)return;let partial='';final='';for(let i=0;i<e.results.length;i++){const item=e.results[i];if(item.isFinal)final+=item[0].transcript+' ';else partial+=item[0].transcript+' '}setInterim(partial.trim());setText((final+partial).trim())};
  r.onerror=(e:any)=>{if(alive.current)setMessage(e.error==='not-allowed'?'Izinkan mikrofon di pengaturan browser.':e.error==='no-speech'?'Suara belum terdengar. Coba lagi.':'Layanan pengenalan suara belum tersedia. Kamu bisa mengetik.')};
  r.onend=()=>{recognition.current=null;if(timer.current)clearTimeout(timer.current);if(alive.current){setListening(false);setInterim('')}};
  try{r.start()}catch{recognition.current=null;setMessage('Mikrofon belum dapat digunakan. Coba lagi.')}
 }
 const draft=parseQuickEntry(text);
 return <section className="card voice-card"><div className="scan-title"><div className="scan-symbol"><AudioLines size={24}/></div><div><h3>Catat dengan suara</h3><p>Ucapkan atau ketik transaksi</p></div></div>
 <div className={'voice-stage '+(listening?'listening':'')}><button type="button" className="voice-mic" disabled={!supported&&!listening} onClick={listening?stop:start} aria-label={listening?'Berhenti merekam':'Mulai catat suara'}>{listening?<Square size={27}/>:<Mic size={33}/>}</button>
 <div className="voice-wave" aria-hidden="true">{Array.from({length:13},(_,i)=><i key={i} style={{'--i':i} as React.CSSProperties}/>)}</div><strong>{listening?'Sedang mendengarkan · '+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'):supported?'Ketuk mikrofon untuk mulai':'Gunakan pencatatan teks'}</strong><small>{listening?(interim?'Membaca ucapan…':'Ucapkan dengan jelas'):'Contoh: kopi lima ribu rupiah'}</small></div>
 <label className="voice-input"><span><Keyboard size={16}/> Teks transaksi</span><textarea rows={3} value={text} disabled={listening} placeholder="Contoh: beli kopi 5000" onChange={e=>{setText(e.target.value);setMessage('')}}/></label>
 {draft&&<div className="voice-summary"><div><small>{draft.type==='income'?'Pemasukan':'Pengeluaran'}</small><strong>{draft.name}</strong></div><b>Rp{draft.amount.toLocaleString('id-ID')}</b></div>}
 {message&&<div className="scan-alert" role="alert"><AlertCircle size={17}/><span>{message}</span></div>}
 <button className="btn primary scan-main" disabled={listening||!text.trim()} onClick={()=>{if(!draft){setMessage('Nominal belum terbaca. Contoh: makan 25000.');return}onDraft(draft)}}><Check size={19}/> Buat draft transaksi</button>
 <p className="note">Pengenalan suara bergantung pada browser dan dapat diproses oleh penyedia layanan suara perangkat. Periksa draft sebelum menyimpan.</p></section>
}
