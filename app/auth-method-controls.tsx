'use client';
import {useEffect,useState} from 'react';
import {Fingerprint,Github,ShieldCheck,KeyRound,Trash2} from 'lucide-react';
import {browserSupportsWebAuthn,startAuthentication,startRegistration} from '@simplewebauthn/browser';
type Provider='google'|'github';
type Status={passkey:boolean;google:boolean;github:boolean;passkeys:{id:string;createdAt:string;lastUsedAt:string|null}[];identities:{provider:Provider;label:string;createdAt:string}[]};
const initial:Status={passkey:false,google:false,github:false,passkeys:[],identities:[]};
const endpoint='/api/auth-methods';
async function request(body?:unknown){
 const r=await fetch(endpoint,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const j=await r.json();if(!r.ok)throw Error(j.error||'Metode login tidak tersedia.');return j;
}
const labels={google:'Google',github:'GitHub'};
const errorText=(e:unknown)=>e instanceof Error&&e.name==='NotAllowedError'?'Verifikasi dibatalkan atau perangkat belum memiliki passkey.':e instanceof Error?e.message:'Verifikasi belum berhasil.';
function GoogleIcon(){return <span aria-hidden="true" style={{fontWeight:800,fontSize:20,color:'#4285f4',lineHeight:1}}>G</span>}
function ProviderIcon({provider}:{provider:Provider}){return provider==='google'?<GoogleIcon/>:<Github size={20}/>}
function useMethods(){
 const [status,setStatus]=useState(initial),[loading,setLoading]=useState(true),[supported,setSupported]=useState(false);
 const refresh=async()=>{try{setStatus(await request())}catch{setStatus(initial)}finally{setLoading(false)}};
 useEffect(()=>{setSupported(browserSupportsWebAuthn());void refresh()},[]);
 return {status,loading,supported,refresh};
}
function redirect(url:string,provider:Provider){
 const target=new URL(url);if(target.protocol!=='https:'||target.hostname!==(provider==='google'?'accounts.google.com':'github.com'))throw Error('Tujuan autentikasi tidak valid.');
 window.location.assign(target.href);
}
export function LoginMethods({disabled,register}:{disabled:boolean;register:boolean}){
 const {status,loading,supported}=useMethods(),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [passkeyEnabled,setPasskeyEnabled]=useState(false);
 useEffect(()=>{try{setPasskeyEnabled(localStorage.getItem('finora-passkey-enabled')==='1')}catch{}},[]);
 const login=async(method:Provider|'passkey')=>{if(busy)return;setBusy(true);setMessage('');
  try{if(method==='passkey'){const {options}=await request({action:'login-options'});const response=await startAuthentication({optionsJSON:options});await request({action:'login-verify',response});window.location.assign('/?authResult=signedin')}
  else{const result=await request({action:'oauth-login',provider:method});redirect(result.url,method)}}catch(e){setMessage(errorText(e));setBusy(false)}};
 return <div style={{display:'grid',gap:8,marginTop:14}}>
  <p style={{textAlign:'center',fontSize:12,color:'#677062',margin:0}}>{register?'Atau daftar dengan':'Atau masuk dengan'}</p>
  {!register&&passkeyEnabled&&status.passkey&&supported&&<button type="button" className="auth-demo" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:9}} disabled={disabled||busy||loading} onClick={()=>void login('passkey')}><Fingerprint size={21}/> Face ID / sidik jari</button>}
  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>{(['google','github'] as const).map(provider=><button key={provider} type="button" className="auth-demo" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8}} disabled={disabled||busy||loading||!status[provider]} onClick={()=>void login(provider)}><ProviderIcon provider={provider}/>{labels[provider]}</button>)}</div>
  {message&&<p className="auth-message" role="alert">{message}</p>}
  {!loading&&(!status.google||!status.github)&&<p style={{fontSize:11,color:'#677062',textAlign:'center',margin:0}}>Login sosial yang belum tersedia dapat diganti dengan email dan kata sandi.</p>}
  
 </div>
}
export function AccountMethods({needsPassword=false}:{needsPassword?:boolean}){
 const {status,loading,supported,refresh}=useMethods();
 const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [action,setAction]=useState<{kind:'register'|'remove-passkey'|'link'|'remove-oauth';id?:string;provider?:Provider}|null>(null);
 const open=(a:NonNullable<typeof action>)=>{setMessage('');setPassword('');setAction(a)};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!action||busy)return;setBusy(true);setMessage('');
  const currentPassword=password;setPassword('');
  try{
   if(action.kind==='register'){const {options}=await request({action:'register-options',currentPassword});const response=await startRegistration({optionsJSON:options});await request({action:'register-verify',response});try{localStorage.setItem('finora-passkey-enabled','1')}catch{};setMessage('Passkey berhasil ditambahkan.')}
   else if(action.kind==='link'&&action.provider){const res=await request({action:'oauth-link',provider:action.provider,currentPassword});redirect(res.url,action.provider);return}
   else{await request({action:action.kind,id:action.id,provider:action.provider,currentPassword});if(action.kind==='remove-passkey'){try{localStorage.removeItem('finora-passkey-enabled')}catch{}};setMessage('Metode login dihapus; sesi perangkat lain berakhir.')}
   await refresh();setAction(null);
  }catch(e){setMessage(errorText(e))}finally{setBusy(false)}};
 return <section className="card account-panel">
  <h3>Metode masuk</h3>
  {needsPassword&&<p className="note">Buat kata sandi Finora di bagian Keamanan terlebih dahulu untuk mengaktifkan passkey atau mengubah metode masuk.</p>}
  <p className="note">Gunakan passkey (Face ID, sidik jari atau PIN perangkat) atau hubungkan akun Google/GitHub. Kata sandi tetap menjadi pilihan pemulihan.</p>
  <button className="account-menu-row" disabled={needsPassword||loading||busy||!supported||!status.passkey} onClick={()=>open({kind:'register'})}><span className="account-row-icon"><Fingerprint size={20}/></span><span><strong>Tambahkan passkey</strong><small>{status.passkey?(supported?'Verifikasi biometrik perangkat':'Browser tidak mendukung passkey'):'Belum tersedia'}</small></span><KeyRound size={17}/></button>
  {status.passkeys.map((key,i)=><button className="account-menu-row" key={key.id} disabled={needsPassword||busy} onClick={()=>open({kind:'remove-passkey',id:key.id})}><span className="account-row-icon"><ShieldCheck size={18}/></span><span><strong>Passkey {i+1}</strong><small>Dibuat {new Date(key.createdAt).toLocaleDateString('id-ID')}</small></span><Trash2 size={17}/></button>)}
  {(['google','github'] as const).map(provider=>{const identity=status.identities.find(x=>x.provider===provider);return <button key={provider} className="account-menu-row" disabled={needsPassword||loading||busy||(!identity&&!status[provider])} onClick={()=>open({kind:identity?'remove-oauth':'link',provider})}><span className="account-row-icon"><ProviderIcon provider={provider}/></span><span><strong>{labels[provider]}</strong><small>{identity?'Terhubung: '+identity.label:status[provider]?'Hubungkan akun':'Belum dikonfigurasi'}</small></span>{identity?<Trash2 size={17}/>:<KeyRound size={17}/>}</button>})}
  {action&&<form onSubmit={submit} style={{display:'grid',gap:10,marginTop:12}}>
   <p className="note">{action.kind==='register'?'Konfirmasi untuk menambahkan passkey.':action.kind==='link'?'Konfirmasi untuk menghubungkan akun '+labels[action.provider!]+'.':'Konfirmasi penghapusan metode login dan akhiri sesi perangkat lain.'}</p>
   <label>Kata sandi Finora saat ini<input required minLength={12} maxLength={128} type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
   <button className="btn primary" type="submit" disabled={busy}>{busy?'Memproses…':'Konfirmasi'}</button><button className="btn" type="button" disabled={busy} onClick={()=>{setAction(null);setPassword('')}}>Batal</button>
  </form>}
  {message&&<p className="note" role="status">{message}</p>}
 </section>
}
