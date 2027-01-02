'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Users,Plus,RefreshCw,Copy,X,ShieldCheck} from 'lucide-react';
import UiDialog from './ui-dialog';
import type {FamilySnapshot} from '../lib/family-savings';
type Action='create'|'join'|'rotate'|'remove'|'leave';
type Form={action:Action;name:string;code:string;memberId?:string};
const labels:Record<Action,string>={create:'Buat keluarga',join:'Gabung keluarga',rotate:'Buat kode baru',remove:'Keluarkan anggota',leave:'Keluar keluarga'};
async function request(body?:unknown):Promise<FamilySnapshot&{code?:string}>{
 const response=await fetch('/api/family',{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Pengaturan keluarga tidak tersedia.');return data;
}
export default function FamilySettings({hidden,workspaceBusy=false,onMembershipChange}:{hidden:boolean;workspaceBusy?:boolean;onMembershipChange?:(family:FamilySnapshot['family'])=>void}){
 const [data,setData]=useState<FamilySnapshot|null>(null),[form,setForm]=useState<Form|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[invite,setInvite]=useState('');
 const lock=useRef(false),alive=useRef(true),callback=useRef(onMembershipChange);callback.current=onMembershipChange;
 const load=useCallback(async()=>{
  if(lock.current)return;setLoading(true);setError('');setInvite('');
  try{const snapshot=await request();if(alive.current){setData(snapshot);callback.current?.(snapshot.family)}}
  catch(e){if(alive.current){setError((e as Error).message);setData(null)}}
  finally{if(alive.current)setLoading(false)}
 },[]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false}},[load]);
 const f=data?.family,owner=!!f?.owner;
 const start=(action:Action,extra:Partial<Form>={})=>{setError('');setNotice('');setForm({action,name:'',code:'',...extra})};
 const close=()=>{if(!lock.current){setForm(null);setError('')}};
 const change=(key:keyof Form,value:string)=>setForm(s=>s?{...s,[key]:value}:s);
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();if(!form||lock.current||workspaceBusy)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const result=await request({...form,familyId:f?.id});if(!alive.current)return;setData(result);if(result.code)setInvite(result.code);else if(!result.family?.owner||form.action==='remove')setInvite('');setForm(null);setNotice(labels[form.action]+' berhasil.');callback.current?.(result.family)}
  catch(e){if(alive.current)setError((e as Error).message)}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 };
 const copy=async()=>{try{await navigator.clipboard.writeText(invite);setNotice('Kode disalin.')}catch{setNotice('Salin kode secara manual.')}};
 const disabled=busy||loading||workspaceBusy;
 return <section className="card account-panel family-feature"><div className="card-head"><div><h3><Users size={20}/> Keluarga</h3><p>{f?f.name:'Gunakan Finora bersama keluarga'}</p></div><button type="button" className="icon-btn" aria-label="Muat ulang keluarga" disabled={disabled} onClick={load}><RefreshCw size={18}/></button></div>
 {loading&&<p role="status">Memuat keluarga…</p>}{!form&&error&&<p className="warning" role="alert">{error}</p>}{notice&&<p role="status" className="account-notice">{notice}</p>}
 {data&&!f&&<><p className="note">Buat atau gabung keluarga. Setelah bergabung, pilih mode Keluarga di bagian atas aplikasi. Saldo pribadi tetap terpisah.</p><div className="manual-actions"><button className="btn primary" disabled={disabled} onClick={()=>start('create')}><Plus size={17}/> Buat keluarga</button><button className="btn" disabled={disabled} onClick={()=>start('join')}>Gabung keluarga</button></div></>}
 {f&&<><p className="note"><ShieldCheck size={15}/> {owner?'Kepala keluarga':'Anggota'} • {(data?.members||[]).length} anggota</p><p className="note">Semua anggota dapat memakai seluruh fitur keuangan keluarga. Hanya kepala keluarga yang mengelola undangan dan anggota.</p>
 {owner&&<button className="btn" disabled={disabled} onClick={()=>start('rotate')}>Buat kode undangan baru</button>}
 {invite&&owner&&<div className="account-field"><strong>Kode keluarga (berlaku 7 hari)</strong><input readOnly aria-label="Kode keluarga" value={invite}/><button type="button" className="btn" onClick={copy}><Copy size={16}/> Salin kode</button><small>Bagikan hanya kepada keluarga.</small></div>}
 <h3>Anggota keluarga</h3>{(data?.members||[]).map(m=><div className="account-info-row" key={m.id}><span className="account-row-icon"><Users size={18}/></span><div><strong>{m.name}</strong><small>{m.owner?'Kepala keluarga':'Anggota'}</small></div>{owner&&!m.owner&&<button className="btn" disabled={disabled} onClick={()=>start('remove',{memberId:m.id,name:m.name})}>Keluarkan</button>}</div>)}{!owner&&<button className="btn" disabled={disabled} onClick={()=>start('leave')}>Keluar keluarga</button>}
 {!!data?.entries?.length&&<details><summary>Riwayat tabungan keluarga sebelumnya</summary><p className="note">Riwayat lama tidak dihapus. Dana tersisa dan target dibawa ke mode Keluarga saat pertama dibuka.</p>{data.entries.map(e=><div className="account-info-row" key={e.id}><div><strong>{e.actorName} · {e.goalName}</strong><small>{new Date(e.createdAt).toLocaleDateString('id-ID')}</small><strong>{hidden?'••••••':(e.amount>0?'+':'−')+'Rp'+Math.abs(e.amount).toLocaleString('id-ID')}</strong></div></div>)}</details>}</>}
 {form&&<UiDialog className="account-security-modal" titleId="family-dialog-title" busy={busy} onClose={close}><div className="card-head"><h2 id="family-dialog-title">{labels[form.action]}</h2><button type="button" className="icon-btn" disabled={busy} aria-label="Tutup" onClick={close}><X size={20}/></button></div><form onSubmit={submit}>
 {form.action==='create'&&<label className="account-field">Nama keluarga<input required maxLength={80} value={form.name} onChange={e=>change('name',e.target.value)}/></label>}
 {form.action==='join'&&<label className="account-field">Kode keluarga<input required autoCapitalize="characters" autoComplete="off" maxLength={40} placeholder="Masukkan kode undangan" value={form.code} onChange={e=>change('code',e.target.value)}/></label>}
 {form.action==='rotate'&&<p>Kode lama akan dinonaktifkan. Kode baru berlaku 7 hari.</p>}
 {form.action==='remove'&&<p>Keluarkan {form.name}? Akses ke seluruh keuangan keluarga dicabut dan kode undangan dinonaktifkan.</p>}
 {form.action==='leave'&&<p>Akses ke seluruh keuangan keluarga akan dicabut. Saldo pribadi tidak berubah; data keluarga tetap ada.</p>}
 {error&&<p className="warning" role="alert">{error}</p>}<div className="manual-actions"><button type="button" className="btn" disabled={busy} onClick={close}>Batal</button><button type="submit" className="btn primary" disabled={busy||workspaceBusy}>{busy?'Memproses…':labels[form.action]}</button></div></form></UiDialog>}
 </section>
}
