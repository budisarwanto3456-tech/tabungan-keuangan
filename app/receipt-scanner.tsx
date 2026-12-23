'use client';
import {useEffect,useRef,useState} from 'react';
import {ScanLine,Check,LoaderCircle,FileImage,Camera} from 'lucide-react';
import type {Worker} from 'tesseract.js';
import {parseReceipt,automaticReceipt,type ReceiptDraft} from '../lib/receipt';
type Draft=ReceiptDraft;
export default function ReceiptScanner({onDraft,onRecord,accounts,today}:{onDraft:(d:Draft)=>void;onRecord:(d:ReturnType<typeof parseReceipt>,account:string)=>string|null;accounts:{id:string;name:string;type:string}[];today:string}){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[filename,setFilename]=useState('');
 const active=useRef(true),worker=useRef<Worker|null>(null),scanLock=useRef(false),postLock=useRef(false);
 const [confidence,setConfidence]=useState(0),[corrected,setCorrected]=useState(false),[direction,setDirection]=useState<''|'income'|'expense'>('');
 useEffect(()=>{active.current=true;return()=>{active.current=false;void worker.current?.terminate()}},[]);
 async function scan(file?:File){
  if(!file||scanLock.current)return;
  setError('');setText('');setFilename(file.name);setStatus('');setConfidence(0);setCorrected(false);setDirection('');postLock.current=false;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){setError('Pilih foto JPG, PNG, atau WebP maksimal 8 MB.');return}
  scanLock.current=true;setBusy(true);setStatus('Menyiapkan OCR lokal...');
  let w:Worker|null=null;
  try{
   const {createWorker,OEM}=await import('tesseract.js');
   const root=location.origin+'/ocr';
   w=await createWorker(['ind','eng'],OEM.LSTM_ONLY,{workerPath:root+'/worker.min.js',corePath:root,langPath:root,workerBlobURL:false,logger:m=>{if(active.current)setStatus(m.status==='recognizing text'?'Membaca struk '+Math.round(m.progress*100)+'%':'Menyiapkan OCR lokal...')}});
   worker.current=w;if(!active.current)return;
   const result=await w.recognize(file);
   if(active.current){const output=result.data.text.trim().slice(0,12000);setText(output);setConfidence(result.data.confidence);if(!output)setError('Tidak ada teks terbaca. Coba foto lebih terang.');else setStatus('Teks terbaca · pilih rekening jika hasil dapat dicatat otomatis.')}
  }catch{if(active.current)setError('OCR tidak dapat membaca foto. Periksa koneksi saat memuat mesin OCR, atau masukkan transaksi manual.')}
  finally{try{await w?.terminate()}catch{}worker.current=null;scanLock.current=false;if(active.current)setBusy(false)}
 }
 const parsed=parseReceipt(text);
 const draft:ReceiptDraft={...parsed,type:direction||parsed.type};
 const bank=draft.type==='income'?draft.destination:draft.source;
 const candidates=accounts.filter(a=>bank?a.name.trim().toUpperCase().replace(/^BANK\s+/,'')===bank:draft.payment==='Tunai'?a.type==='Cash':false);
 const eligible=!busy&&!corrected&&automaticReceipt(draft,confidence,today);
 function record(account:string){
  if(!account||!eligible||!draft.type||postLock.current)return;
  postLock.current=true;
  const failure=onRecord(draft,account);
  if(failure){postLock.current=false;setError(failure)}
 }

 return <section className="card scanner-card"><div className="card-head"><div><h3><ScanLine size={19}/> Scan struk</h3><p>OCR lokal · Bahasa Indonesia & Inggris</p></div></div>
  <div className="ocr-source-grid">
   <label className={'ocr-upload ocr-camera'+(busy?' ocr-disabled':'')}><Camera size={25} aria-hidden="true"/><strong>Ambil foto struk</strong><small>Kamera HP</small><input aria-label="Ambil foto struk dengan kamera" type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.target.value=''}}/></label>
   <label className={'ocr-upload'+(busy?' ocr-disabled':'')}><FileImage size={25} aria-hidden="true"/><strong>Pilih dari galeri</strong><small>Foto tersimpan</small><input aria-label="Pilih foto struk dari galeri" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.target.value=''}}/></label>
  </div>
  <p className="note ocr-source-note">JPG, PNG, WebP · maksimal 8 MB. Kamera belakang digunakan jika didukung HP dan browser; di desktop pemilih file dapat muncul.</p>
  {filename&&<p className="ocr-filename"><FileImage size={15} aria-hidden="true"/> <span>{filename}</span></p>}
  <p className="note">Foto dan teks tidak dikirim ke server. Mesin OCR diunduh dari Finora saat pertama digunakan.</p>
  {busy&&<p role="status"><LoaderCircle size={16} className="ocr-spin"/> {status}</p>}
  {!busy&&status&&<p role="status" className="note">{status}</p>}
  {error&&<p role="alert" className="warning">{error}</p>}
  {text&&!busy&&<><div className="mini-grid"><div className="mini-metric"><span>Nominal terdeteksi</span><strong>{draft.amount?'Rp'+draft.amount.toLocaleString('id-ID'):'Perlu diisi'}</strong></div><div className="mini-metric"><span>Tanggal</span><strong>{draft.date||'Perlu diperiksa'}</strong></div></div>
  <p><strong>{draft.name}</strong> · {draft.payment||'Cara bayar belum terdeteksi'}</p>
  {draft.digital&&<p className="note">Pengirim: {draft.source||'Tidak terbaca'} · Penerima: {draft.destination||'Tidak terbaca'}</p>}
  {eligible&&accounts.length>0?<>{!parsed.type&&<label>Jenis transaksi<select value={direction} onChange={e=>setDirection(e.target.value as ''|'income'|'expense')}><option value="">Pilih arah dana</option><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select></label>}{draft.type&&<><p className="note">{draft.type==='income'?'Pemasukan':'Pengeluaran'} · {draft.category}{candidates.length===1?' · Saran rekening: '+candidates[0].name:''}</p><label>{draft.type==='income'?'Masuk ke rekening mana?':'Bayar dari rekening mana?'}<select value="" onChange={e=>record(e.target.value)}><option value="">Pilih rekening</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.type}{candidates.length===1&&a.id===candidates[0].id?' (terdeteksi)':''}</option>)}</select></label><p className="note">Setelah rekening dipilih, transaksi langsung dicatat tanpa tombol Simpan.</p></>}</>:<p className="note">{accounts.length===0?'Tambahkan rekening sebelum mencatat.':'Nominal, tanggal atau kualitas hasil OCR perlu diperiksa. Gunakan pencatatan manual agar tidak salah mencatat.'}</p>}
  <details><summary>Lihat atau koreksi teks struk</summary><label>Teks struk<textarea rows={5} value={text} onChange={e=>{setText(e.target.value.slice(0,12000));setCorrected(true);setError('')}}/></label></details>
  <button className="btn" onClick={()=>{onDraft(draft);setText('');setFilename('');setStatus('')}}><Check size={17}/> Koreksi / catat manual</button></>}

 </section>
}
