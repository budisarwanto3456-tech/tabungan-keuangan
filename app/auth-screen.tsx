'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Eye,EyeOff} from 'lucide-react';
import {MoneyLoader} from './money-loader';
import {LoginMethods} from './auth-method-controls';

const slides=[
 {image:'save',title:'Mulai kebiasaan menabung',description:'Buat target impian, sisihkan saldo, dan lihat progres tabungan setiap hari.'},
 {image:'wallet',title:'Semua uang, satu tempat',description:'Pantau pemasukan, pengeluaran, transfer, rekening bank, dompet digital, dan tunai.'},
 {image:'scan',title:'Catat struk dalam hitungan detik',description:'Foto atau pilih struk dari galeri. Finora membantu membaca dan menyiapkan draft transaksi untuk diperiksa.'},
 {image:'goal',title:'Rencanakan masa depanmu',description:'Kelola anggaran, utang piutang, aset, wishlist, kalender pembayaran, dan simulasi dana aman.'},
 {image:'insight',title:'Kenali arah keuanganmu',description:'Lihat arus kas, laporan, analisis cerdas, serta pengingat keuangan. Kelola catatan dengan akun pribadimu.'}
];
type Props={onboard:boolean;finish:()=>void;email:string;setEmail:(v:string)=>void;password:string;setPassword:(v:string)=>void;invite:string;setInvite:(v:string)=>void;register:boolean;setRegister:(v:boolean)=>void;busy:boolean;configured:boolean;message:string;submit:()=>void;replay:()=>void;retry?:()=>void};
export default function AuthScreen(p:Props){
 const [index,setIndex]=useState(0),[visible,setVisible]=useState(false);const start=useRef(0);
 useEffect(()=>{if(p.onboard)return;setIndex(0);if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const timer=setInterval(()=>{if(document.hidden||document.activeElement?.matches('input,textarea,select'))return;setIndex(i=>(i+1)%slides.length)},4300);return()=>clearInterval(timer)},[p.onboard]);
 const slide=slides[index];
 return <div className={'auth-screen '+(p.onboard?'onboarding':'login-screen')}>
 <div className="auth-art" onTouchStart={e=>{start.current=e.touches[0].clientX}} onTouchEnd={e=>{if(!p.onboard)return;const diff=e.changedTouches[0].clientX-start.current;if(Math.abs(diff)>40)setIndex(i=>Math.max(0,Math.min(slides.length-1,i+(diff<0?1:-1))))}}>
 {p.onboard&&<button type="button" className="auth-skip" onClick={p.finish} style={{position:'absolute',top:'calc(12px + env(safe-area-inset-top))',left:17,zIndex:2,border:0,borderRadius:12,padding:'10px 15px',background:'#f1f5e9',color:'#435d18',fontWeight:650}}>Lewati</button>}
 <div className="auth-brand" style={p.onboard?{left:'auto',right:17,top:'calc(12px + env(safe-area-inset-top))'}:undefined}><img src="/brand/logo-192.png" alt="" width={39} height={39}/><strong>finora<span>.</span></strong></div>
 <img className="auth-illustration" key={slide.image} src={'/brand/onboarding/'+slide.image+'.webp'} width={512} height={512} alt="Ilustrasi keuangan Finora"/>
 {!p.onboard&&<div className="auth-art-caption"><strong>{slide.title}</strong><p>{slide.description}</p></div>}
 </div>
 <section className="auth-sheet"><div className="auth-inner">{p.onboard?<><div className="onboard-dots" aria-label={'Slide '+(index+1)+' dari '+slides.length}>{slides.map((s,i)=><span key={s.image} className={i===index?'current':''}/>)}</div><h1>{slide.title}</h1><p className="auth-description">{slide.description}</p><button className="auth-primary" onClick={()=>index===slides.length-1?p.finish():setIndex(i=>i+1)}>{index===slides.length-1?'Mulai Finora':'Lanjut'}<ArrowRight size={19}/></button></>:<>
 <h1>{p.register?'Buat akun':'Selamat datang kembali!'}</h1><p className="auth-description">{p.register?'Mulai kelola keuangan bersama Finora.':'Masuk untuk mengelola keuangan pribadimu.'}</p>
 <form onSubmit={e=>{e.preventDefault();p.submit()}}>
 <label>Email<input type="email" autoComplete="email" value={p.email} onChange={e=>p.setEmail(e.target.value)} placeholder="nama@email.com" required/></label>
 <label>Kata sandi<div className="password-field"><input type={visible?'text':'password'} autoComplete={p.register?'new-password':'current-password'} value={p.password} onChange={e=>p.setPassword(e.target.value)} minLength={12} maxLength={128} placeholder="Minimal 12 karakter" required/><button type="button" aria-label={visible?'Sembunyikan kata sandi':'Tampilkan kata sandi'} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div></label>
 {p.register&&<label>Kode undangan<input type="password" value={p.invite} onChange={e=>p.setInvite(e.target.value)} required/></label>}
 {p.message&&<p className="auth-message" role="status">{p.message}</p>}
 {!p.configured&&<p className="auth-message">Layanan akun belum dapat diakses. Periksa koneksi dan muat ulang.</p>}
 {p.retry&&<button className="auth-link" type="button" disabled={p.busy} onClick={p.retry}>Coba muat akun kembali</button>}
 <button className="auth-primary" type="submit" disabled={p.busy||!p.configured}>{p.busy?<><MoneyLoader small label="Menyiapkan akun"/> Mohon tunggu…</>:<>{p.register?'Daftar':'Masuk'}<ArrowRight size={19}/></>}</button>
 </form>
 {!p.register&&<LoginMethods disabled={p.busy||!p.configured}/>}
 <button className="auth-link" onClick={()=>{p.setRegister(!p.register);setVisible(false)}}>{p.register?'Sudah punya akun? Masuk':'Belum punya akun? Daftar'}</button>
 <button className="auth-link auth-replay" onClick={()=>{setIndex(0);p.replay()}}>Kenali Finora</button>
 <a className="auth-link" href="/landing" style={{display:"block",textAlign:"center",textDecoration:"none"}}>Tentang Finora</a>
 </>}</div></section></div>
}
