'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ScanLine,Check,FileImage,Camera,RotateCcw,ShieldCheck,AlertCircle,ArrowRight,Sparkles} from 'lucide-react';
import type {Worker} from 'tesseract.js';
import {parseReceipt,automaticReceipt,reviewableReceipt,resolveReceipt,receiptAccounts,receiptCorrection,type ResolvedReceipt} from '../lib/receipt';
type Props={onRecord:(d:ResolvedReceipt,account:string,to?:string)=>string|null;accounts:{id:string;name:string;type:string}[];today:string};
const timeout=<T,>(p:Promise<T>,ms:number)=>new Promise<T>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('timeout')),ms);p.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})});
async function decode(file:File):Promise<HTMLImageElement>{
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();await timeout(new Promise<void>((res,rej)=>{img.onload=()=>res();img.onerror=()=>rej(Error('decode'));img.src=url}),10000);
  return img;
 }finally{URL.revokeObjectURL(url)}
}
function prepare(img:HTMLImageElement,contrast=false,rotation=0):HTMLCanvasElement{
  let sx=0,sy=0,sw=img.naturalWidth,sh=img.naturalHeight;
  if(contrast){
   // Locate neutral paper against colored backgrounds on a small sample, with padding.
   const sample=document.createElement('canvas');const ratio=180/Math.max(sw,sh);sample.width=Math.max(1,Math.round(sw*ratio));sample.height=Math.max(1,Math.round(sh*ratio));const g=sample.getContext('2d',{willReadFrequently:true});
   if(g){g.drawImage(img,0,0,sample.width,sample.height);const pixels=g.getImageData(0,0,sample.width,sample.height).data,rows=new Uint16Array(sample.height),cols=new Uint16Array(sample.width);
    for(let y=0;y<sample.height;y++)for(let x=0;x<sample.width;x++){const i=(y*sample.width+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(Math.max(r,g,b)-Math.min(r,g,b)<24&&(r+g+b)/3>110){rows[y]++;cols[x]++}}
    const ys=Array.from(rows).map((v,i)=>v>sample.width*.35?i:-1).filter(i=>i>=0),xs=Array.from(cols).map((v,i)=>v>sample.height*.35?i:-1).filter(i=>i>=0);
    if(ys.length&&xs.length){const l=Math.max(0,xs[0]-4),t=Math.max(0,ys[0]-4),r=Math.min(sample.width,xs.at(-1)!+5),b=Math.min(sample.height,ys.at(-1)!+5);
     if((r-l)*(b-t)>sample.width*sample.height*.28){sx=Math.floor(l/sample.width*sw);sy=Math.floor(t/sample.height*sh);sw=Math.min(sw-sx,Math.ceil((r-l)/sample.width*sw));sh=Math.min(sh-sy,Math.ceil((b-t)/sample.height*sh));}
    }
   }
  }
  const scale=Math.min(2, (contrast?2400:1800)/Math.max(sw,sh),Math.sqrt((contrast?3200000:1800000)/(sw*sh)));
  const c=document.createElement('canvas');const width=Math.max(1,Math.round(sw*scale)),height=Math.max(1,Math.round(sh*scale));c.width=rotation%180?height:width;c.height=rotation%180?width:height;
  const ctx=c.getContext('2d');if(!ctx)throw Error('canvas');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  if(contrast)ctx.filter='grayscale(1) contrast(1.4)';ctx.translate(c.width/2,c.height/2);ctx.rotate(rotation*Math.PI/180);ctx.drawImage(img,sx,sy,sw,sh,-width/2,-height/2,width,height);
  return c;
}
async function aiTranscription(img:HTMLImageElement,signal:AbortSignal):Promise<string>{
 // Keep the whole document, including transaction status and final total rows.
 const canvas=prepare(img);
 let image:string;
 try{image=canvas.toDataURL('image/jpeg',.83);if(image.length>800000)image=canvas.toDataURL('image/jpeg',.66);if(image.length>800000)throw Error('image size')}finally{canvas.width=0;canvas.height=0}
 const res=await fetch('/api/receipt-ai',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',signal,body:JSON.stringify({consent:true,image})});
 const body=await res.json();
 if(!res.ok||typeof body.text!=='string'||!body.text.trim())throw Error('vision');
 return body.text;
}
export default function ReceiptScanner({onRecord,accounts,today}:Props){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[stage,setStage]=useState(''),[progress,setProgress]=useState(0),[error,setError]=useState(''),[preview,setPreview]=useState(''),[filename,setFilename]=useState(''),[confidence,setConfidence]=useState(0),[direction,setDirection]=useState<''|'income'|'expense'>(''),[account,setAccount]=useState(''),[target,setTarget]=useState(''),[scanTime,setScanTime]=useState('00:00:00'),[autoFailed,setAutoFailed]=useState(false),[aiEnabled,setAiEnabled]=useState(false),[aiResult,setAiResult]=useState(false),[edited,setEdited]=useState(false),[aiNote,setAiNote]=useState(''),[manualAmount,setManualAmount]=useState<string|null>(null);
 const aiAbort=useRef<AbortController|null>(null);
 const logger=useRef<(m:{status:string;progress:number})=>void>(()=>{});
 const active=useRef(true),worker=useRef<Worker|null>(null),lock=useRef(false),postLock=useRef(false),autoAttempt=useRef(false),lastFile=useRef<File|null>(null),previewRef=useRef('');
 useEffect(()=>{active.current=true;return()=>{active.current=false;aiAbort.current?.abort();void worker.current?.terminate().catch(()=>{});worker.current=null;logger.current=()=>{};if(previewRef.current)URL.revokeObjectURL(previewRef.current)}},[]);
 async function scan(file?:File,vision=aiEnabled){
  if(!file||lock.current)return;
  setError('');setAiResult(false);setEdited(false);setAiNote('');setManualAmount(null);setText('');setConfidence(0);setDirection('');setAccount('');setTarget('');setScanTime(new Date().toLocaleTimeString('en-GB',{hour12:false}));setProgress(0);postLock.current=false;autoAttempt.current=false;setAutoFailed(false);
  if(!(['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(file.type)||(!file.type&&/\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name)))||file.size>20*1024*1024){setError('Pilih foto JPG, PNG, WebP atau HEIC yang tidak melebihi 20 MB.');return}
  lastFile.current=file;setFilename(file.name);if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current=URL.createObjectURL(file);setPreview(previewRef.current);
  lock.current=true;setBusy(true);setStage('Menyiapkan foto');setProgress(4);
  let w:Worker|null=worker.current;let pass=0;let expired=false;
  const update=(n:number,label:string)=>{if(active.current&&!expired){setProgress(p=>Math.max(p,Math.min(99,Math.round(n))));setStage(label)}};
  try{
   const img=await decode(file);if(!active.current)return;
   if(vision){
    update(12,'AI sedang membaca struk');
    const controller=new AbortController();aiAbort.current=controller;const timer=setTimeout(()=>controller.abort(),20500);
    try{
     const transcript=await aiTranscription(img,controller.signal);if(!active.current)return;
     const p=resolveReceipt(parseReceipt(transcript),today,new Date().toLocaleTimeString('en-GB',{hour12:false}));
     if(p.blocked||(reviewableReceipt(p,today)&&p.recognized)){
      setText(transcript.trim().slice(0,12000));setAiResult(true);setConfidence(0);setProgress(100);setStage('AI selesai membaca');return;
     }
     setAiNote('AI belum menemukan detail yang valid. Finora mencoba OCR lokal.');
    }catch{if(active.current)setAiNote('AI tidak tersedia atau terlalu lama. Finora mencoba OCR lokal.')}
    finally{clearTimeout(timer);if(aiAbort.current===controller)aiAbort.current=null}
   }
   if(!active.current)return;
   const image=prepare(img);update(10,'Memuat mesin OCR');
   const {createWorker,OEM,PSM}=await import('tesseract.js');const root=location.origin+'/ocr';
   logger.current=m=>{
    const p=Number.isFinite(m.progress)?m.progress:0;
    if(m.status==='recognizing text')update(pass===0?38+p*32:74+p*23,pass===0?'Membaca dokumen':'Memeriksa ulang teks');
    else if(m.status.includes('language'))update(20+p*10,'Memuat bahasa');
    else if(m.status.includes('initializ'))update(30+p*7,'Menyiapkan pengenalan');
    else update(10+p*10,'Memuat mesin OCR');
   };
   if(!w){
   const creating=createWorker(['ind','eng'],OEM.LSTM_ONLY,{workerPath:root+'/worker.min.js',corePath:root+'/tesseract-core-lstm.wasm.js',langPath:root,workerBlobURL:false,cachePath:'finora-ocr-v2',errorHandler:()=>{},logger:m=>logger.current(m)});
   creating.then(created=>{if(expired||!active.current)void created.terminate().catch(()=>{})},()=>{});
   w=await timeout(creating,45000);if(!active.current){void w.terminate().catch(()=>{});return}worker.current=w;
   }
   if(!active.current)return;
   await timeout(w.setParameters({tessedit_pageseg_mode:PSM.AUTO}),5000);
   const deadline=performance.now()+35000;
   const remaining=()=>Math.max(1,deadline-performance.now());
   let result;try{result=(await timeout(w.recognize(image),Math.min(22000,remaining()))).data}finally{image.width=0;image.height=0}
   const quality=(d:typeof result)=>{const p=parseReceipt(d.text);return (p.amount?120:0)+(p.itemSumVerified?75:0)-(p.itemSumConflict?100:0)+(p.date?45:0)+(p.time?15:0)+(p.type?20:0)+(p.source?15:0)+(p.recognized?25:0)+Math.min(p.items.length,4)*8+d.confidence-(p.dateUncertain||p.timeUncertain||p.blocked?150:0)};
   const usable=(d:typeof result)=>{const p=parseReceipt(d.text);return !!p.amount&&p.recognized&&!p.blocked&&!p.dateUncertain&&!p.timeUncertain&&(!p.withdrawal||!!p.source)&&!p.itemSumConflict&&!p.itemCountUncertain&&(d.confidence>=78||p.itemSumVerified)};
   const candidates=[result];
   if(!usable(result)){
    // Favor automatic orientation for a poor first pass, rather than four
    // full-resolution rotations. At most two enhanced retries share the OCR deadline.
    const rotations=img.naturalWidth>img.naturalHeight*1.12?[270,90]:[0];
    for(const rotation of rotations){
     if(!active.current||expired||remaining()<2500)break;
     pass=1;update(73,rotation?'Memutar dan membaca ulang foto':'Memperjelas teks');
     try{const enhanced=prepare(img,true,rotation);await timeout(w.setParameters({tessedit_pageseg_mode:rotation?PSM.AUTO:PSM.SINGLE_BLOCK}),Math.min(3000,remaining()));
      const next=await (async()=>{try{return (await timeout(w.recognize(enhanced,{rotateAuto:rotation===0}),Math.min(16000,remaining()))).data}finally{enhanced.width=0;enhanced.height=0}})();candidates.push(next);
      if(quality(next)>quality(result))result=next;
      if(usable(result))break;
     }catch{expired=true;break}
    }
   }
   // Reject contradictory credible totals rather than silently choosing one.
   const selected=parseReceipt(result.text);
   if((!usable(result)&&result.confidence<78)||candidates.some(c=>{const p=parseReceipt(c.text);return c.confidence>=70&&p.recognized&&(p.blocked||p.dateUncertain||p.timeUncertain||(p.amount&&selected.amount&&p.amount!==selected.amount)||(p.date&&selected.date&&p.date!==selected.date)||(p.time&&selected.time&&p.time!==selected.time))}))result={...result,confidence:0};
   if(active.current){setText(result.text.trim().slice(0,12000));setConfidence(result.confidence);setProgress(100);setStage('Scan selesai');if(!result.text.trim())setError('Teks belum terbaca. Coba foto lebih tajam atau catat manual.')}
  }catch(e){expired=true;if(active.current){setStage('Scan belum berhasil');setError('Foto belum bisa diproses. Coba ulang dengan koneksi stabil atau foto yang lebih jelas. Kamu tetap bisa mencatat transaksi manual.');}}
  finally{logger.current=()=>{};if(expired||!active.current){if(worker.current===w)worker.current=null;try{if(w)await timeout(w.terminate(),1000)}catch{}}lock.current=false;if(active.current)setBusy(false)}
 }
 const parsed=useMemo(()=>parseReceipt(text),[text]);const correction=receiptCorrection(parsed.amount,manualAmount);const draft=useMemo(()=>resolveReceipt({...parsed,amount:correction.amount,type:direction||parsed.type},today,scanTime),[parsed,correction.amount,direction,today,scanTime]);
 const eligible=!busy&&!aiResult&&!edited&&automaticReceipt(draft,confidence,today);
 const reviewable=!busy&&reviewableReceipt(draft,today);
 const needsConfirmation=!eligible||autoFailed;
 const match=useMemo(()=>receiptAccounts(draft,accounts),[draft,accounts]);
 const suggested=match.candidates,cashAccounts=match.cash;
 const selectedAccount=account||match.source||'',selectedTarget=target||match.target||'';
 function record(id:string,to?:string,confirmed=false){
  if(!id||!reviewable||(!eligible&&!confirmed)||!draft.type||postLock.current)return false;
  if(draft.type==='transfer'&&(!to||to===id))return false;
  postLock.current=true;setError('');
  const failure=onRecord(draft,id,to);
  if(failure){postLock.current=false;setError(failure);return false}
  return true;
 }
 // One automatic attempt per scan; failed validations (including duplicates or
 // insufficient funds) stay visible instead of retrying on every render.
 useEffect(()=>{
  if(!eligible||!match.ready||autoAttempt.current||postLock.current||!match.source)return;
  autoAttempt.current=true;
  if(!record(match.source,match.target))setAutoFailed(true);
 });
 return <section className="card scanner-card scanner-v2">
 <div className="scan-title"><div className="scan-symbol"><ScanLine size={24}/></div><div><h3>Scan dokumen</h3><p>Struk belanja dan bukti transfer</p></div></div>
 <div style={{margin:'12px 0'}}><button type="button" className={'btn'+(aiEnabled?' primary':'')} aria-label="Scan AI Vision" aria-pressed={aiEnabled} aria-describedby="scan-ai-consent" disabled={busy} onClick={()=>setAiEnabled(v=>!v)} style={{width:'100%',justifyContent:'space-between',minHeight:44,gap:8}}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><Sparkles size={17} aria-hidden="true"/> Scan AI Vision</span><span style={{fontSize:12,fontWeight:600}}>{aiEnabled?'Aktif':'Nonaktif'}</span></button><p id="scan-ai-consent" className="note" style={{fontSize:12,margin:'6px 0 0'}}>Aktifkan untuk mengirim foto ke Cloudflare AI. Jika AI gagal, OCR lokal tetap tersedia.</p></div>
 <div className="ocr-source-grid">
 <label className={'ocr-upload ocr-camera'+(busy?' ocr-disabled':'')}><Camera size={26}/><strong>Ambil foto</strong><small>Kamera</small><input aria-label="Ambil foto dengan kamera" type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.target.value=''}}/></label>
 <label className={'ocr-upload'+(busy?' ocr-disabled':'')}><FileImage size={26}/><strong>Pilih foto</strong><small>Galeri</small><input aria-label="Pilih foto dari galeri" type="file" accept="image/*" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.target.value=''}}/></label>
 </div>
 {preview&&<div className={'scan-preview '+(busy?'is-scanning':'')}><img src={preview} alt="Pratinjau dokumen"/>{busy&&<div className="scanner-overlay"><i/><span/><b/><em/></div>}{!busy&&progress===100&&!error&&<div className="scan-check"><Check size={20}/></div>}</div>}
 {filename&&<div className="scan-filename"><FileImage size={16}/><span>{filename}</span>{!busy&&<button type="button" className="scan-retry" onClick={()=>void scan(lastFile.current||undefined)}><RotateCcw size={16}/> Ulang</button>}</div>}
 {(busy||progress>0)&&<div className="scan-progress" role="status"><div><strong>{stage}</strong><strong>{progress}%</strong></div><div className="scan-track" role="progressbar" aria-label="Progres OCR" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{width:progress+'%'}}/></div></div>}
 {aiNote&&!busy&&<p className="note" role="status">{aiNote}</p>}
 {preview&&!busy&&!aiResult&&<button className="btn" type="button" disabled={!aiEnabled} onClick={()=>void scan(lastFile.current||undefined,true)} style={{width:'100%',justifyContent:'center'}}><Sparkles size={17}/> Baca ulang dengan AI</button>}
 {error&&<div className="scan-alert" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
 {text&&!busy&&<div className="scan-result">
 <div className="scan-result-header"><strong>Hasil pembacaan {aiResult?'AI':''}</strong><span>{draft.withdrawal?'Tarik tunai':draft.digital?'Bukti transfer':'Struk belanja'}</span></div>
 <div className="mini-grid"><div className="mini-metric"><span>Nominal</span><strong>{draft.amount?'Rp'+draft.amount.toLocaleString('id-ID'):'Perlu diisi'}</strong></div><div className="mini-metric"><span>Tanggal</span><strong>{draft.date||'Periksa ulang'}</strong><small>{draft.dateSource==='scan'?'Tanggal scan':''}</small></div><div className="mini-metric"><span>Jam</span><strong>{draft.time||'—'}</strong><small>{draft.timeSource==='scan'?'Jam scan (tidak terbaca)':''}</small></div></div>
 {!draft.blocked&&<label>Koreksi nominal total (Rp)<input inputMode="numeric" value={correction.value} placeholder="Isi sesuai total struk" onChange={e=>{setEdited(true);setConfidence(0);setManualAmount(e.target.value);setError('')}}/></label>}
 <p><strong>{draft.name}</strong></p>{draft.pricedItems.length>0?<div style={{display:'grid',gap:5,marginBottom:12}}>{draft.pricedItems.map((item,i)=><div key={i} style={{display:'flex',justifyContent:'space-between',gap:8}}><span>{item.name}</span><strong style={{whiteSpace:'nowrap'}}>Rp{item.amount.toLocaleString('id-ID')}</strong></div>)}</div>:draft.detail&&<p style={{overflowWrap:'anywhere'}}>{draft.detail}</p>}{draft.itemSumConflict&&<p className="note">Jumlah rincian berbeda dari total tercetak. Periksa sebelum mencatat.</p>}{draft.itemCountUncertain&&<p className="note">Sebagian rincian belum terbaca. Periksa total atau baca dengan AI.</p>}<div className="mini-grid"><div className="mini-metric"><span>Jenis</span><strong>{draft.type==='expense'?'Pengeluaran':draft.type==='income'?'Pemasukan':draft.type==='transfer'?'Transfer (tarik tunai)':'Periksa arah dana'}</strong></div><div className="mini-metric"><span>Kategori</span><strong>{draft.type==='income'?'Lainnya':draft.type==='transfer'?'Transfer':draft.category}</strong></div></div>{(draft.digital||draft.source)&&<div className="scan-bank"><span>Pengirim <strong>{draft.source||'Periksa'}</strong></span><ArrowRight size={16}/><span>Penerima <strong>{draft.withdrawal?'Cash':draft.destination||draft.payment||'Periksa'}</strong></span></div>}
 {draft.digital&&!parsed.type&&<label>Jenis transaksi<select value={direction} onChange={e=>{setDirection(e.target.value as typeof direction);setAccount('')}}><option value="">Pilih arah dana</option><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select></label>}
 {reviewable&&accounts.length>0&&draft.type?<>{eligible&&match.ready&&!autoFailed?<p className="note" role="status">Rekening terdeteksi. Mencatat transaksi otomatis…</p>:<>
 {(!match.source||autoFailed)?<label>{draft.type==='income'?'Dana masuk ke':'Sumber dana (pilih untuk langsung mencatat)'}<select value={selectedAccount} onChange={e=>{const id=e.target.value;setAccount(id);if(!needsConfirmation){if(draft.type!=='transfer')record(id);else if(selectedTarget)record(id,selectedTarget)}}}><option value="">Pilih bank, e-wallet atau cash</option>{['Bank','E-wallet','Cash'].map(type=><optgroup key={type} label={type}>{accounts.filter(a=>a.type===type&&(draft.type!=='transfer'||a.type!=='Cash')).map(a=><option key={a.id} value={a.id}>{a.name}{suggested.some(s=>s.id===a.id)?' · Saran':''}</option>)}</optgroup>)}</select></label>:<p className="note">Rekening terdeteksi: <strong>{accounts.find(a=>a.id===match.source)?.name}</strong></p>}
 {draft.type==='transfer'&&(!match.target||autoFailed)&&cashAccounts.length>0&&<label>Rekening tunai tujuan<select value={selectedTarget} onChange={e=>{const id=e.target.value;setTarget(id);if(!needsConfirmation&&selectedAccount)record(selectedAccount,id)}}><option value="">Pilih cash</option>{cashAccounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
 {draft.type==='transfer'&&!cashAccounts.length?<p className="note">Tambahkan rekening Cash terlebih dahulu untuk mencatat tarik tunai.</p>:needsConfirmation?<><p className="note">{autoFailed?'Pencatatan otomatis belum berhasil. Periksa pesan di atas.':'Pembacaan perlu konfirmasi. Jika nominal, tanggal, jam dan rekening di atas sudah benar, kamu bisa langsung mencatat tanpa scan ulang.'}</p><button type="button" className="btn primary" style={{width:'100%',justifyContent:'center',minHeight:48}} disabled={!selectedAccount||(draft.type==='transfer'&&!selectedTarget)} onClick={()=>record(selectedAccount,selectedTarget||undefined,true)}><Check size={20}/> Data sudah benar · Catat transaksi</button></>:<p className="note">Pilih hanya rekening yang belum terdeteksi.</p>}</>}</>:<p className="note">{draft.blocked?'Status transaksi belum berhasil. Jangan catat sebagai transaksi selesai.':!draft.type?'Pilih arah dana dari bukti transfer.':!accounts.length?'Tambahkan rekening terlebih dahulu.':'Nominal atau waktu transaksi belum valid. Koreksi teks di bawah tanpa perlu foto ulang.'}</p>}
 <details><summary>Periksa atau koreksi teks hasil {aiResult?'AI':'OCR'}</summary><p className="note">Perbaiki angka atau tulisan yang salah. Hasil akan dihitung kembali dan memerlukan konfirmasi.</p><textarea aria-label="Koreksi teks hasil pembacaan" rows={5} value={text} onChange={e=>{setEdited(true);setConfidence(0);setManualAmount(null);setAccount('');setTarget('');setDirection('');setError('');setText(e.target.value)}}/></details>

 </div>}
 <div className="scan-privacy"><ShieldCheck size={17}/><span>OCR lokal tidak mengunggah foto. AI Vision hanya mengirim foto jika diaktifkan; foto tidak disimpan di database Finora. JPG, PNG, WebP, HEIC jika browser mendukung · maks. 20 MB.</span></div>
 </section>
}




