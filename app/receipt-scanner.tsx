'use client';
import {useEffect,useRef,useState} from 'react';
import {ScanLine,Check,LoaderCircle,FileImage,Camera} from 'lucide-react';
import type {Worker} from 'tesseract.js';
import {parseReceipt} from '../lib/receipt';
type Draft={name:string;amount?:number;date?:string};
export default function ReceiptScanner({onDraft}:{onDraft:(d:Draft)=>void}){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[filename,setFilename]=useState('');
 const active=useRef(true),worker=useRef<Worker|null>(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false;void worker.current?.terminate()}},[]);
 async function scan(file?:File){
  if(!file||busy)return;
  setError('');setText('');setFilename(file.name);setStatus('');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){setError('Pilih foto JPG, PNG, atau WebP maksimal 8 MB.');return}
  setBusy(true);setStatus('Menyiapkan OCR lokal...');
  let w:Worker|null=null;
  try{
   const {createWorker,OEM}=await import('tesseract.js');
   const root=location.origin+'/ocr';
   w=await createWorker(['ind','eng'],OEM.LSTM_ONLY,{workerPath:root+'/worker.min.js',corePath:root,langPath:root,workerBlobURL:false,logger:m=>{if(active.current)setStatus(m.status==='recognizing text'?'Membaca struk '+Math.round(m.progress*100)+'%':'Menyiapkan OCR lokal...')}});
   worker.current=w;if(!active.current)return;
   const result=await w.recognize(file);
   if(active.current){const output=result.data.text.trim().slice(0,12000);setText(output);if(!output)setError('Tidak ada teks terbaca. Coba foto lebih terang.');else setStatus('Teks terbaca · periksa nominal dan tanggal.')}
  }catch{if(active.current)setError('OCR tidak dapat membaca foto. Periksa koneksi saat memuat mesin OCR, atau masukkan transaksi manual.')}
  finally{try{await w?.terminate()}catch{}worker.current=null;if(active.current)setBusy(false)}
 }
 const draft=parseReceipt(text);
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
  {text&&<><label>Teks struk (boleh dikoreksi)<textarea rows={5} value={text} onChange={e=>setText(e.target.value.slice(0,12000))}/></label><div className="mini-grid"><div className="mini-metric"><span>Nominal terdeteksi</span><strong>{draft.amount?'Rp'+draft.amount.toLocaleString('id-ID'):'Perlu diisi'}</strong></div><div className="mini-metric"><span>Tanggal</span><strong>{draft.date||'Perlu diperiksa'}</strong></div></div><button className="btn primary" onClick={()=>{onDraft(draft);setText('');setFilename('');setStatus('')}}><Check size={17}/> Buka draft transaksi</button><p className="note">Hasil OCR bisa keliru. Nama, kategori, rekening, tanggal dan nominal wajib diperiksa sebelum simpan.</p></>}
 </section>
}
