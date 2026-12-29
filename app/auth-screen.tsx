'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Eye,EyeOff,Mail,ShieldCheck,LockKeyhole,CheckCircle2} from 'lucide-react';
import {MoneyLoader} from './money-loader';
import {LoginMethods} from './auth-method-controls';

const slides=[
 {image:'save',title:'Mulai kebiasaan menabung',description:'Buat target impian, sisihkan saldo, dan lihat progres tabungan setiap hari.'},
 {image:'wallet',title:'Semua uang, satu tempat',description:'Pantau pemasukan, pengeluaran, transfer, rekening bank, dompet digital, dan tunai.'},
 {image:'scan',title:'Catat struk dalam hitungan detik',description:'Foto atau pilih struk dari galeri. Finora membantu membaca dan menyiapkan draft transaksi untuk diperiksa.'},
 {image:'goal',title:'Rencanakan masa depanmu',description:'Kelola anggaran, utang piutang, aset, wishlist, kalender pembayaran, dan simulasi dana aman.'},
 {image:'insight',title:'Kenali arah keuanganmu',description:'Lihat arus kas, laporan, analisis cerdas, serta pengingat keuangan. Kelola catatan dengan akun pribadimu.'}
];
export type AuthStage='credentials'|'forgot'|'otp'|'reset-done';
export type EmailChallenge={id:string;purpose:'register'|'verify'|'reset';email:string;resendAt:number;expiresAt:number};
type Props={stage:AuthStage;challenge:EmailChallenge|null;otpReady:boolean;onForgot:()=>void;onBack:()=>void;onRecovery:()=>void;onOtp:(code:string,newPassword:string,confirmPassword:string)=>void;onResend:()=>void;onboard:boolean;finish:()=>void;email:string;setEmail:(v:string)=>void;password:string;setPassword:(v:string)=>void;register:boolean;setRegister:(v:boolean)=>void;busy:boolean;configured:boolean;message:string;submit:()=>void;replay:()=>void;retry?:()=>void};
export default function AuthScreen(p:Props){
 const [index,setIndex]=useState(0),[visible,setVisible]=useState(false);const start=useRef(0);
 useEffect(()=>{if(p.onboard)return;setIndex(0);if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const timer=setInterval(()=>{if(document.hidden||document.activeElement?.matches('input,textarea,select'))return;setIndex(i=>(i+1)%slides.length)},4300);return()=>clearInterval(timer)},[p.onboard]);
 const slide=slides[index];
 return <div className={'auth-screen '+(p.onboard?'onboarding':'login-screen auth-stage-'+p.stage+(p.stage==='otp'&&p.challenge?.purpose==='reset'?' auth-reset-password':''))}>
 <div className="auth-art" onTouchStart={e=>{start.current=e.touches[0].clientX}} onTouchEnd={e=>{if(!p.onboard)return;const diff=e.changedTouches[0].clientX-start.current;if(Math.abs(diff)>40)setIndex(i=>Math.max(0,Math.min(slides.length-1,i+(diff<0?1:-1))))}}>
 {p.onboard&&<button type="button" className="auth-skip" onClick={p.finish} style={{position:'absolute',top:'calc(12px + env(safe-area-inset-top))',left:17,zIndex:2,border:0,borderRadius:12,padding:'10px 15px',background:'#f1f5e9',color:'#435d18',fontWeight:650}}>Lewati</button>}
 <div className="auth-brand" style={p.onboard?{left:'auto',right:17,top:'calc(12px + env(safe-area-inset-top))'}:undefined}><img src="/brand/logo-192.png" alt="" width={39} height={39}/><strong>finora<span>.</span></strong></div>
 <img className="auth-illustration" key={slide.image} src={'/brand/onboarding/'+slide.image+'.webp'} width={512} height={512} alt="Ilustrasi keuangan Finora"/>
 {!p.onboard&&<div className="auth-art-caption"><strong>{slide.title}</strong><p>{slide.description}</p></div>}
 </div>
 <section className="auth-sheet"><div className="auth-inner">{p.onboard?<><div className="onboard-dots" aria-label={'Slide '+(index+1)+' dari '+slides.length}>{slides.map((s,i)=><span key={s.image} className={i===index?'current':''}/>)}</div><h1>{slide.title}</h1><p className="auth-description">{slide.description}</p><button className="auth-primary" onClick={()=>index===slides.length-1?p.finish():setIndex(i=>i+1)}>{index===slides.length-1?'Mulai Finora':'Lanjut'}<ArrowRight size={19}/></button></>:p.stage!=='credentials'?<RecoveryScreen key={p.stage} p={p}/>:<>
 <h1>{p.register?'Buat akun':'Selamat datang kembali!'}</h1><p className="auth-description">{p.register?'Mulai kelola keuangan bersama Finora.':'Masuk untuk mengelola keuangan pribadimu.'}</p>
 <form onSubmit={e=>{e.preventDefault();p.submit()}}>
 <label>Email<input type="email" autoComplete="email" value={p.email} onChange={e=>p.setEmail(e.target.value)} placeholder="nama@email.com" required/></label>
 <label>Kata sandi<div className="password-field"><input type={visible?'text':'password'} autoComplete={p.register?'new-password':'current-password'} value={p.password} onChange={e=>p.setPassword(e.target.value)} minLength={12} maxLength={128} placeholder="Minimal 12 karakter" required/><button type="button" aria-label={visible?'Sembunyikan kata sandi':'Tampilkan kata sandi'} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div></label>
 {!p.register&&<button type="button" className="auth-link auth-forgot" onClick={p.onForgot} disabled={p.busy}>Lupa kata sandi?</button>}
 {p.message&&<p className="auth-message" role="status">{p.message}</p>}
 {!p.configured&&<p className="auth-message">Layanan akun belum dapat diakses. Periksa koneksi dan muat ulang.</p>}
 {p.retry&&<button className="auth-link" type="button" disabled={p.busy} onClick={p.retry}>Coba muat akun kembali</button>}
 <button className="auth-primary" type="submit" disabled={p.busy||!p.configured}>{p.busy?<><MoneyLoader small label="Menyiapkan akun"/> Mohon tunggu…</>:<>{p.register?'Daftar':'Masuk'}<ArrowRight size={19}/></>}</button>
 </form>
 <LoginMethods disabled={p.busy||!p.configured} register={p.register}/>
 <footer className="auth-footer"><button className="auth-link auth-switch" onClick={()=>{p.setRegister(!p.register);setVisible(false)}}>{p.register?'Sudah punya akun? Masuk':'Belum punya akun? Daftar'}</button>
 <div className="auth-footer-links"><button className="auth-link auth-replay" onClick={()=>{setIndex(0);p.replay()}}>Kenali Finora</button><span aria-hidden="true">·</span><a className="auth-link auth-about" href="/?view=website">Tentang Finora</a></div></footer>
 </>}</div></section></div>
}

function RecoveryScreen({p}:{p:Props}){
 const [code,setCode]=useState(''),[next,setNext]=useState(''),[confirmation,setConfirmation]=useState(''),[show,setShow]=useState(false),[now,setNow]=useState(Date.now()),[localError,setLocalError]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);
 const challenge=p.challenge;
 useEffect(()=>{setCode('');setNow(Date.now());setLocalError('')},[challenge?.id,challenge?.resendAt]);
 useEffect(()=>{if(p.stage!=='otp')return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[p.stage]);
 const reset=challenge?.purpose==='reset',remaining=Math.max(0,Math.ceil(((challenge?.resendAt||0)-now)/1000)),expired=!!challenge&&now>=challenge.expiresAt;
 const message=localError||p.message;
 const busy=p.busy;
 if(p.stage==='reset-done')return <div className="auth-recovery"><span className="auth-recovery-icon"><CheckCircle2 size={31}/></span><h1>Kata sandi diperbarui</h1><p className="auth-description">Masuk kembali menggunakan kata sandi baru. Sesi sebelumnya telah diakhiri untuk melindungi akunmu.</p><button className="auth-primary" onClick={p.onBack}>Kembali masuk<ArrowRight size={18}/></button></div>;
 return <div className="auth-recovery">
 <button className="auth-back" type="button" onClick={p.onBack} disabled={busy}><ArrowLeft size={18}/> Kembali</button>
 {p.stage==='forgot'?<>
 <span className="auth-recovery-icon"><LockKeyhole size={29}/></span><h1>Lupa kata sandi?</h1><p className="auth-description">Masukkan email yang telah terverifikasi. Kami akan mengirim kode untuk memulihkan akunmu.</p>
 <form onSubmit={e=>{e.preventDefault();p.onRecovery()}}>
 <label>Email akun<input type="email" autoComplete="email" required value={p.email} onChange={e=>p.setEmail(e.target.value)} placeholder="nama@email.com"/></label>
 {message&&<p className="auth-message" role="alert">{message}</p>}
 {!p.otpReady&&<p className="auth-message" role="status">Layanan pengiriman kode belum tersedia saat ini.</p>}
 <button className="auth-primary" disabled={busy||!p.otpReady||!p.configured} type="submit">{busy?<><MoneyLoader small label="Mengirim kode"/> Mengirim…</>:<>Kirim kode OTP <ArrowRight size={18}/></>}</button>
 </form>
 </>:challenge?<><span className="auth-recovery-icon"><Mail size={29}/></span><h1>{reset?'Pulihkan akun':'Verifikasi email'}</h1><p className="auth-description">{reset?'Jika email telah terverifikasi, kode akan dikirim ke alamat berikut.':'Masukkan kode 6 digit yang kami kirim ke:'}</p><p className="auth-email-address">{challenge.email}</p>
 <form onSubmit={e=>{e.preventDefault();setLocalError('');if(reset&&next!==confirmation){setLocalError('Konfirmasi kata sandi tidak cocok.');return}p.onOtp(code,next,confirmation)}}>
 <label htmlFor="finora-otp">Kode OTP</label>
 <div className="auth-otp-field" onClick={()=>inputRef.current?.focus()}>
 <input id="finora-otp" ref={inputRef} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>{setCode(e.target.value.replace(/[^0-9]/g,'').slice(0,6));setLocalError('')}} aria-label="Kode OTP 6 digit"/>
 <div className="auth-otp-cells" aria-hidden="true">{Array.from({length:6},(_,i)=><span key={i} className={i===code.length?'active':code[i]?'filled':''}><span className="auth-otp-digit" key={code[i]||'empty'}>{code[i]||'·'}</span></span>)}</div></div>
 {reset&&<><label>Kata sandi baru<div className="password-field"><input type={show?'text':'password'} autoComplete="new-password" minLength={12} maxLength={128} value={next} onChange={e=>setNext(e.target.value)} required placeholder="Minimal 12 karakter"/><button type="button" aria-label={show?'Sembunyikan kata sandi':'Tampilkan kata sandi'} onClick={()=>setShow(v=>!v)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></label><label>Konfirmasi kata sandi<input type={show?'text':'password'} autoComplete="new-password" minLength={12} maxLength={128} required placeholder="Ulangi kata sandi baru" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label></>}
 {message&&<p className="auth-message" role="alert">{message}</p>}
 {expired&&<p className="auth-message" role="status">Kode sudah kedaluwarsa. Kembali dan minta kode baru.</p>}
 <button type="submit" className="auth-primary" disabled={busy||expired||code.length!==6}>{busy?<><MoneyLoader small label="Memeriksa kode"/> Memeriksa…</>:<>{reset?'Simpan kata sandi':'Verifikasi & masuk'}<ArrowRight size={18}/></>}</button>
 <button type="button" className="auth-link auth-resend" disabled={busy||expired||remaining>0} onClick={()=>{setLocalError('');p.onResend()}}>{remaining>0?'Kirim ulang dalam '+remaining+' dtk':'Kirim ulang kode'}</button>
 </form><div className="auth-otp-note"><ShieldCheck size={17}/><span>Kode berlaku 10 menit. Jangan bagikan kepada siapa pun.</span></div>
 </>:null}
 </div>
}
