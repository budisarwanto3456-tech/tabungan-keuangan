import {createHmac,randomInt,timingSafeEqual} from 'node:crypto';
export type Purpose='register'|'verify'|'reset';
export const createOtp=()=>String(randomInt(0,1000000)).padStart(6,'0');
export const otpDigest=(id:string,purpose:Purpose,code:string,secret=process.env.FINORA_OTP_SECRET||'')=>{
 if(secret.length<32)throw Error('OTP key unavailable');
 return createHmac('sha256',secret).update(id+':'+purpose+':'+code).digest('hex');
};
export const matchesOtp=(actual:string,expected:string)=>/^[a-f0-9]{64}$/.test(actual)&&/^[a-f0-9]{64}$/.test(expected)&&timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex'));
export function otpMessage(purpose:Purpose,code:string){
 const title=purpose==='reset'?'Atur ulang kata sandi':'Verifikasi email Finora';
 const text=purpose==='reset'?'Gunakan kode ini untuk mengatur ulang kata sandi Finora.':'Gunakan kode ini untuk memverifikasi email Finora.';
 return {subject:title+' — kode keamanan',text:title+'\n\n'+text+'\nKode: '+code+'\nBerlaku 10 menit. Jangan bagikan kode ini kepada siapa pun, termasuk tim Finora.\nJika bukan kamu, abaikan email ini.',html:'<div style="background:#f4f6ef;padding:24px;font-family:Arial,sans-serif;color:#202520"><div style="max-width:480px;margin:auto;background:#fff;border:1px solid #e2e6dc;border-radius:24px;padding:28px"><strong style="font-size:27px;letter-spacing:-1px">finora<span style="color:#8ec500">.</span></strong><h1 style="font-size:23px;line-height:1.3">'+title+'</h1><p style="line-height:1.65">'+text+'</p><div style="text-align:center;background:#eaffb7;border:1px solid #b9e85c;border-radius:16px;padding:19px;font-weight:700;letter-spacing:8px;font-size:30px;color:#192300">'+code+'</div><p style="font-size:14px;line-height:1.6">Berlaku 10 menit. Jangan bagikan kode ini kepada siapa pun, termasuk tim Finora.</p><p style="font-size:13px;color:#626761">Jika kamu tidak meminta kode, abaikan email ini.</p></div></div>'};
}
