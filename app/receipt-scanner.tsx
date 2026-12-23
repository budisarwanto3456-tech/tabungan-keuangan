'use client';
import {useEffect,useRef,useState} from 'react';
import {ScanLine,Check,FileImage,Camera,RotateCcw,ShieldCheck,AlertCircle,ArrowRight} from 'lucide-react';
import type {Worker} from 'tesseract.js';
import {parseReceipt,automaticReceipt,type ReceiptDraft} from '../lib/receipt';
type Props={onDraft:(d:ReceiptDraft)=>void;onRecord:(d:ReceiptDraft,account:string)=>string|null;accounts:{id:string;name:string;type:string}[];today:string};
const timeout=<T,>(p:Promise<T>,ms:number)=>new Promise<T>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('timeout')),ms);p.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})});
async function prepare(file:File,contrast=false):Promise<Blob>{
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();await timeout(new Promise<void>((res,rej)=>{img.onload=()=>res();img.onerror=()=>rej(Error('decode'));img.src=url}),10000);
  const scale=Math.min(2.5,1800/Math.max(img.naturalWidth,img.naturalHeight),Math.sqrt(2200000/(img.naturalWidth*img.naturalHeight)));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=c.getContext('2d');if(!ctx)throw Error('canvas');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  if(contrast)ctx.filter='grayscale(1) contrast(1.45)';ctx.drawImage(img,0,0,c.width,c.height);
  return await new Promise<Blob>((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('encode')),'image/png'));
 }finally{URL.revokeObjectURL(url)}
}
export default function ReceiptScanner({onDraft,onRecord,accounts,today}:Props){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[stage,setStage]=useState(''),[progress,setProgress]=useState(0),[error,setError]=useState(''),[preview,setPreview]=useState(''),[filename,setFilename]=useState(''),[confidence,setConfidence]=useState(0),[direction,setDirection]=useState<''|'income'|'expense'>(''),[account,setAccount]=useState(''),[corrected,setCorrected]=useState(false);
 const active=useRef(true),worker=useRef<Worker|null>(null),lock=useRef(false),postLock=useRef(false),lastFile=useRef<File|null>(null),previewRef=useRef('');
 useEffect(()=>{active.current=true;return()=>{active.current=false;void worker.current?.terminate().catch(()=>{});if(previewRef.current)URL.revokeObjectURL(previewRef.current)}},[]);
 async function scan(file?:File){
  if(!file||lock.current)return;
  setError('');setText('');setConfidence(0);setDirection('');setAccount('');setCorrected(false);setProgress(0);postLock.current=false;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){setError('Pilih JPG, PNG atau WebP yang tidak melebihi 8 MB.');return}
  lastFile.current=file;setFilename(file.name);if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current=URL.createObjectURL(file);setPreview(previewRef.current);
  lock.current=true;setBusy(true);setStage('Menyiapkan foto');setProgress(4);
  let w:Worker|null=null;let pass=0;let expired=false;
  const update=(n:number,label:string)=>{if(active.current&&!expired){setProgress(p=>Math.max(p,Math.min(99,Math.round(n))));setStage(label)}};
  try{
   const image=await prepare(file);update(10,'Memuat mesin OCR');
   const {createWorker,OEM,PSM}=await import('tesseract.js');const root=location.origin+'/ocr';
   const creating=createWorker(['ind','eng'],OEM.LSTM_ONLY,{workerPath:root+'/worker.min.js',corePath:root+'/tesseract-core-lstm.wasm.js',langPath:root,workerBlobURL:false,cachePath:'finora-ocr-v2',errorHandler:()=>{},logger:m=>{
    const p=Number.isFinite(m.progress)?m.progress:0;
    if(m.status==='recognizing text')update(pass===0?38+p*32:74+p*23,pass===0?'Membaca dokumen':'Memeriksa ulang teks');
    else if(m.status.includes('language'))update(20+p*10,'Memuat bahasa');
    else if(m.status.includes('initializ'))update(30+p*7,'Menyiapkan pengenalan');
    else update(10+p*10,'Memuat mesin OCR');
   }});
   creating.then(created=>{if(expired||!active.current)void created.terminate().catch(()=>{})},()=>{});
   w=await timeout(creating,45000);worker.current=w;if(!active.current)return;
   await timeout(w.setParameters({tessedit_pageseg_mode:PSM.AUTO}),5000);
   let result=(await timeout(w.recognize(image),45000)).data;
   const first=parseReceipt(result.text);
   if(!first.amount||!first.date||(first.digital&&(!first.source||!first.destination))||result.confidence<75){
    pass=1;update(73,'Memperjelas dokumen');
    try{const enhanced=await prepare(file,true);await timeout(w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT}),5000);const second=(await timeout(w.recognize(enhanced),40000)).data;
     const quality=(d:typeof result)=>{const p=parseReceipt(d.text);return (p.amount?100:0)+(p.date?45:0)+(p.source?15:0)+(p.destination?15:0)+d.confidence};
     if(quality(second)>quality(result))result=second;
     const a=first.amount,b=parseReceipt(second.text).amount;if(a&&b&&a!==b){result={...result,confidence:0};}
    }catch{/* keep first complete result if retry fails */}
   }
   if(active.current){setText(result.text.trim().slice(0,12000));setConfidence(result.confidence);setProgress(100);setStage('Scan selesai');if(!result.text.trim())setError('Teks belum terbaca. Coba foto lebih tajam atau catat manual.')}
  }catch(e){expired=true;if(active.current){setStage('Scan belum berhasil');setError('Foto belum bisa diproses. Coba ulang dengan koneksi stabil atau foto yang lebih jelas. Kamu tetap bisa mencatat transaksi manual.');}}
  finally{try{await w?.terminate()}catch{}worker.current=null;lock.current=false;if(active.current)setBusy(false)}
 }
 const parsed=parseReceipt(text);const draft={...parsed,type:direction||parsed.type};
 const eligible=!busy&&!corrected&&automaticReceipt(draft,confidence,today);
 const bank=draft.type==='income'?draft.destination:draft.source;
 const suggested=accounts.filter(a=>bank?a.name.trim().toUpperCase().replace(/^BANK\s+/,'')===bank:draft.payment==='Tunai'?a.type==='Cash':false);
 function record(id:string){if(!id||!eligible||!draft.type||postLock.current)return;postLock.current=true;setError('');const failure=onRecord(draft,id);if(failure){postLock.current=false;setAccount('');setError(failure)}}
 return <section className="card scanner-card scanner-v2">
 <div className="scan-title"><div className="scan-symbol"><ScanLine size={24}/></div><div><h3>Scan dokumen</h3><p>Struk belanja dan bukti transfer</p></div></div>
 <div className="ocr-source-grid">
 <label className={'ocr-upload ocr-camera'+(busy?' ocr-disabled':'')}><Camera size={26}/><strong>Ambil foto</strong><small>Kamera</small><input aria-label="Ambil foto dengan kamera" type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.target.value=''}}/></label>
 <label className={'ocr-upload'+(busy?' ocr-disabled':'')}><FileImage size={26}/><strong>Pilih foto</strong><small>Galeri</small><input aria-label="Pilih foto dari galeri" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.target.value=''}}/></label>
 </div>
 {preview&&<div className={'scan-preview '+(busy?'is-scanning':'')}><img src={preview} alt="Pratinjau dokumen"/>{busy&&<div className="scanner-overlay"><i/><span/><b/><em/></div>}{!busy&&progress===100&&!error&&<div className="scan-check"><Check size={20}/></div>}</div>}
 {filename&&<div className="scan-filename"><FileImage size={16}/><span>{filename}</span>{!busy&&<button type="button" className="scan-retry" onClick={()=>void scan(lastFile.current||undefined)}><RotateCcw size={16}/> Ulang</button>}</div>}
 {(busy||progress>0)&&<div className="scan-progress" role="status"><div><strong>{stage}</strong><strong>{progress}%</strong></div><div className="scan-track" role="progressbar" aria-label="Progres OCR" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{width:progress+'%'}}/></div></div>}
 {error&&<div className="scan-alert" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
 {text&&!busy&&<div className="scan-result">
 <div className="scan-result-header"><strong>Hasil pembacaan</strong><span>{draft.digital?'Bukti transfer':'Struk belanja'}</span></div>
 <div className="mini-grid"><div className="mini-metric"><span>Nominal</span><strong>{draft.amount?'Rp'+draft.amount.toLocaleString('id-ID'):'Perlu diisi'}</strong></div><div className="mini-metric"><span>Tanggal</span><strong>{draft.date||'Periksa ulang'}</strong></div></div>
 <p><strong>{draft.name}</strong></p>{draft.detail&&<p style={{overflowWrap:'anywhere'}}>{draft.detail}</p>}<div className="mini-grid"><div className="mini-metric"><span>Jenis</span><strong>{draft.type==='expense'?'Pengeluaran':draft.type==='income'?'Pemasukan':'Periksa arah dana'}</strong></div><div className="mini-metric"><span>Kategori</span><strong>{draft.type==='income'?'Lainnya':draft.category}</strong></div></div>{draft.digital&&<div className="scan-bank"><span>Pengirim <strong>{draft.source||'Periksa'}</strong></span><ArrowRight size={16}/><span>Penerima <strong>{draft.destination||'Periksa'}</strong></span></div>}
 {draft.digital&&!parsed.type&&<label>Jenis transaksi<select value={direction} onChange={e=>{setDirection(e.target.value as typeof direction);setAccount('')}}><option value="">Pilih arah dana</option><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select></label>}
 {eligible&&accounts.length>0&&draft.type?<><label>{draft.type==='income'?'Dana masuk ke':'Sumber dana (pilih untuk langsung mencatat)'}<select value={account} onChange={e=>{const id=e.target.value;setAccount(id);record(id)}}><option value="">Pilih bank, e-wallet atau cash</option>{['Bank','E-wallet','Cash'].map(type=><optgroup key={type} label={type}>{accounts.filter(a=>a.type===type).map(a=><option key={a.id} value={a.id}>{a.name}{suggested.length===1&&suggested[0].id===a.id?' · Saran':''}</option>)}</optgroup>)}</select></label><p className="note">Memilih sumber dana langsung mencatat transaksi.</p></>:<p className="note">{draft.blocked?'Status transaksi belum berhasil. Jangan catat sebagai transaksi selesai.':!draft.type?'Pilih arah dana dari bukti transfer.':'Periksa nominal, tanggal, dan rekening sebelum mencatat.'}</p>}
 <details><summary>Periksa teks hasil OCR</summary><textarea aria-label="Teks hasil OCR" rows={5} value={text} onChange={e=>{setText(e.target.value.slice(0,12000));setCorrected(true);setError('')}}/></details>
 <button className="btn scan-main" onClick={()=>onDraft(draft)}><Check size={17}/> Buka draft & koreksi</button>
 </div>}
 <div className="scan-privacy"><ShieldCheck size={17}/><span>Foto diproses di perangkat, tidak diunggah. JPG, PNG, WebP · maks. 8 MB.</span></div>
 </section>
}

