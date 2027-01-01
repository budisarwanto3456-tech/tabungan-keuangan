'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Users,Target,Plus,RefreshCw,Copy,ArrowDownLeft,ArrowUpRight,X,ShieldCheck} from 'lucide-react';
import UiDialog from './ui-dialog';
import type {FamilySnapshot,PersonalWorkspace} from '../lib/family-savings';
type Action='create'|'join'|'rotate'|'remove'|'leave'|'goal-create'|'goal-edit'|'deposit'|'withdraw';
type Form={action:Action;name:string;target:string;amount:string;note:string;code:string;requestId:string;accountId:string;goalId?:string;memberId?:string};
const labels:Record<Action,string>={create:'Buat keluarga',join:'Gabung keluarga',rotate:'Buat kode baru',remove:'Keluarkan anggota',leave:'Keluar keluarga','goal-create':'Buat target','goal-edit':'Edit target',deposit:'Catat setoran',withdraw:'Catat penarikan'};
const rupiah=(n:number)=>'Rp'+new Intl.NumberFormat('id-ID').format(n);
async function request(body?:unknown):Promise<FamilySnapshot&{code?:string;workspace?:PersonalWorkspace}>{
 const response=await fetch('/api/family',{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Object.assign(new Error(data.error||'Tabungan keluarga tidak tersedia.'),{status:response.status});
 return data;
}
export default function FamilySavings({hidden,settings=false,onSettings,accounts=[],revision,workspaceBusy=false,onWorkspace,onRefreshWorkspace}:{hidden:boolean;settings?:boolean;onSettings?:()=>void;accounts?:{id:string;name:string;balance:number}[];revision?:number;workspaceBusy?:boolean;onWorkspace?:(data:PersonalWorkspace)=>void;onRefreshWorkspace?:()=>void}){
 const [data,setData]=useState<FamilySnapshot|null>(null),[form,setForm]=useState<Form|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[invite,setInvite]=useState('');
 const lock=useRef(false), version=useRef(0), alive=useRef(true);
 const load=useCallback(async()=>{
  if(lock.current)return;const seq=++version.current;setLoading(true);setError('');setInvite('');
  try{const snapshot=await request();if(alive.current&&seq===version.current)setData(snapshot)}
  catch(e){if(alive.current&&seq===version.current){setError((e as Error).message);setData(null)}}
  finally{if(alive.current&&seq===version.current)setLoading(false)}
 },[]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;version.current++}},[load]);
 const f=data?.family,owner=!!f?.owner;
 useEffect(()=>{if(!f?.owner)setInvite('')},[f?.id,f?.owner]);
 const money=(n:number)=>hidden?'••••••':rupiah(n);
 const start=(action:Action,extra:Partial<Form>={})=>{setError('');setNotice('');setForm({action,name:'',target:'',amount:'',note:'',code:'',requestId:crypto.randomUUID(),accountId:accounts[0]?.id||'',...extra})};
 const close=()=>{if(!lock.current){setForm(null);setError('')}};
 const change=(key:keyof Form,value:string)=>setForm(s=>s?{...s,[key]:value}:s);
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();if(!form||lock.current)return;const financial=['deposit','withdraw'].includes(form.action);if(financial&&workspaceBusy){setError('Tunggu perubahan rekening tersimpan.');return;}lock.current=true;version.current++;setLoading(false);setBusy(true);setError('');setNotice('');
  const body={...form,familyId:f?.id,target:Number(form.target),amount:Number(form.amount),revision};
  try{const result=await request(body);if(result.workspace)onWorkspace?.(result.workspace);if(!alive.current)return;setData(result);if(result.code)setInvite(result.code);else if(!result.family?.owner||form.action==='remove')setInvite('');setForm(null);setNotice(labels[form.action]+' berhasil.')}
  catch(e){if(alive.current)setError((e as Error).message);if(financial&&((e as any).status===409||!(e as any).status))onRefreshWorkspace?.()}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 };
 const copy=async()=>{try{await navigator.clipboard.writeText(invite);setNotice('Kode disalin.')}catch{setNotice('Salin kode secara manual.')}};
 const goals=data?.goals||[],entries=data?.entries||[];
 return <div className="family-feature">
 <section className="card account-panel">
  <div className="card-head"><div><h2><Users size={20}/> {settings?'Keluarga':'Nabung bareng keluarga'}</h2><p>{f?f.name:'Satu tujuan, dicapai bersama.'}</p></div><button type="button" className="icon-btn" aria-label="Muat ulang keluarga" disabled={busy||loading} onClick={load}><RefreshCw size={18}/></button></div>
  {loading&&<p role="status">Memuat data keluarga…</p>}
  {!form&&error&&<p className="warning" role="alert">{error}</p>}
  {notice&&<p role="status" className="account-notice">{notice}</p>}
  {data&&!f&&<><p className="note">Buat keluarga atau gabung dengan kode undangan. Saldo dan transaksi pribadi tetap privat.</p><div className="manual-actions"><button className="btn primary" disabled={busy||loading} onClick={()=>start('create')}><Plus size={17}/> Buat keluarga</button><button className="btn" disabled={busy||loading} onClick={()=>start('join')}>Gabung keluarga</button></div></>}
  {f&&<><p className="note"><ShieldCheck size={15}/> {owner?'Kepala keluarga':'Anggota'} • {(data?.members||[]).length} anggota</p>{!settings&&<><small>Dana keluarga tercatat</small><h2>{money(goals.reduce((sum,g)=>sum+g.amount,0))}</h2><p className="note">Setor mengurangi saldo rekeningmu; tarik menambah saldo rekeningmu. Ini pencatatan, bukan transfer uang bank.</p>{onSettings&&<button type="button" className="btn" onClick={onSettings}>Kelola keluarga</button>}</>}
  {owner&&<div className="manual-actions"><button className="btn" disabled={busy||loading} onClick={()=>start('rotate')}>Buat kode undangan baru</button>{!settings&&<button className="btn primary" disabled={busy||loading} onClick={()=>start('goal-create')}><Plus size={17}/> Target bersama</button>}</div>}
  {invite&&owner&&<div className="account-field"><strong>Kode keluarga (berlaku 7 hari)</strong><input readOnly aria-label="Kode keluarga" value={invite}/><button type="button" className="btn" onClick={copy}><Copy size={16}/> Salin kode</button><small>Bagikan hanya kepada keluarga. Kode lama tidak berlaku setelah dibuat ulang.</small></div>}
  {settings&&<><h3>Anggota keluarga</h3>{(data?.members||[]).map(m=><div className="account-menu-row" key={m.id}><span className="account-row-icon"><Users size={18}/></span><span><strong>{m.name}</strong><small>{m.owner?'Kepala keluarga':'Anggota'}</small></span>{owner&&!m.owner&&<button className="btn" disabled={busy||loading} onClick={()=>start('remove',{memberId:m.id,name:m.name})}>Keluarkan</button>}</div>)}{!owner&&<button className="btn" disabled={busy||loading} onClick={()=>start('leave')}>Keluar keluarga</button>}</>}
  </>}
 </section>
 {!settings&&f&&<>{!accounts.length&&<p className="note">Tambahkan rekening pribadi untuk mencatat setoran atau penarikan.</p>}{workspaceBusy&&<p className="note">Tunggu perubahan saldo pribadi tersimpan.</p>}<section className="card"><h3>Kontribusi anggota</h3><p className="note">Total setoran anggota aktif, sebelum penarikan.</p>{(data?.members||[]).map(m=><div className="account-info-row" key={m.id}><span className="account-row-icon"><Users size={18}/></span><div><strong>{m.name}</strong><small>{m.owner?'Kepala keluarga':'Anggota'}</small><strong>{money(m.contribution)}</strong></div></div>)}</section><div className="module-grid item-grid">{goals.map(g=><section className="card item-card" key={g.id}><span className="goal-icon"><Target size={22}/></span><h3>{g.name}</h3><h2>{money(g.amount)}</h2>{!hidden&&<div className="progress"><div style={{width:Math.min(100,g.amount/g.target*100)+'%'}}/></div>}<small>Target {money(g.target)} · {hidden?'•••':Math.round(g.amount/g.target*100)+'%'}</small><div className="manual-actions"><button className="btn primary" disabled={busy||loading||workspaceBusy||!accounts.length} onClick={()=>start('deposit',{goalId:g.id,name:g.name})}><ArrowDownLeft size={16}/> Setor</button>{owner&&<><button className="btn" disabled={busy||loading||workspaceBusy||!accounts.length||g.amount===0} onClick={()=>start('withdraw',{goalId:g.id,name:g.name})}><ArrowUpRight size={16}/> Tarik</button><button className="btn" disabled={busy||loading} onClick={()=>start('goal-edit',{goalId:g.id,name:g.name,target:String(g.target)})}>Edit</button></>}</div></section>)}</div>{!goals.length&&<section className="card"><h3>Belum ada target bersama</h3><p>{owner?'Buat target untuk memulai tabungan bersama.':'Tunggu kepala keluarga membuat target.'}</p></section>}
 <section className="card"><h3>Aktivitas keluarga</h3>{!entries.length&&<p className="note">Belum ada setoran atau penarikan.</p>}{entries.map(e=><div className="account-info-row" key={e.id}><span className="account-row-icon">{e.amount>0?<ArrowDownLeft size={18}/>:<ArrowUpRight size={18}/>}</span><div><strong>{e.actorName} · {e.goalName}</strong><small>{new Date(e.createdAt).toLocaleString('id-ID')} {e.note?'· '+e.note:''}</small><strong>{e.amount>0?'+':'−'}{money(Math.abs(e.amount))}</strong></div></div>)}</section></>}
 {form&&<UiDialog className="account-security-modal" titleId="family-dialog-title" busy={busy} onClose={close}><div className="card-head"><h2 id="family-dialog-title">{labels[form.action]}</h2><button type="button" className="icon-btn" disabled={busy} aria-label="Tutup" onClick={close}><X size={20}/></button></div>
 <form onSubmit={submit}>
 {['create','goal-create','goal-edit'].includes(form.action)&&<label className="account-field">{form.action==='create'?'Nama keluarga':'Nama target'}<input required maxLength={80} value={form.name} onChange={e=>change('name',e.target.value)}/></label>}
 {form.action==='join'&&<label className="account-field">Kode keluarga<input required autoCapitalize="characters" autoComplete="off" maxLength={40} placeholder="Masukkan kode undangan" value={form.code} onChange={e=>change('code',e.target.value)}/></label>}
 {['goal-create','goal-edit'].includes(form.action)&&<label className="account-field">Target (Rp)<input required type="number" min={1} max={1000000000000} step={1} inputMode="numeric" value={form.target} onChange={e=>change('target',e.target.value)}/></label>}
 {['deposit','withdraw'].includes(form.action)&&<><p>{form.name}</p><label className="account-field">{form.action==='deposit'?'Rekening sumber':'Rekening penerima'}<select required value={form.accountId} onChange={e=>change('accountId',e.target.value)}><option value="">Pilih rekening</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} — {money(a.balance)}</option>)}</select></label><label className="account-field">Nominal (Rp)<input required type="number" min={1} max={1000000000000} step={1} inputMode="numeric" value={form.amount} onChange={e=>change('amount',e.target.value)}/></label><label className="account-field">Catatan (opsional, terlihat keluarga)<input maxLength={200} value={form.note} onChange={e=>change('note',e.target.value)}/></label><p className="note">Saldo rekening dan tabungan keluarga berubah bersamaan setelah dikonfirmasi server. Pastikan pemindahan uang sebenarnya sudah dilakukan.</p></>}
 {form.action==='rotate'&&<p>Kode lama akan dinonaktifkan. Kode baru berlaku 7 hari.</p>}
 {form.action==='remove'&&<p>Keluarkan {form.name}? Aksesnya dicabut, kode undangan dinonaktifkan, dan riwayat kontribusi tetap tercatat.</p>}
 {form.action==='leave'&&<p>Akses ke tabungan keluarga akan dicabut. Riwayat kontribusi tetap tercatat; tidak ada pengembalian dana otomatis.</p>}
 {error&&<p className="warning" role="alert">{error}</p>}<div className="manual-actions"><button type="button" className="btn" disabled={busy} onClick={close}>Batal</button><button type="submit" className="btn primary" disabled={busy||(['deposit','withdraw'].includes(form.action)&&workspaceBusy)}>{busy?'Memproses…':labels[form.action]}</button></div></form></UiDialog>}
 </div>
}
