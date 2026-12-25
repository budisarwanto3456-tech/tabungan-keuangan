// A social-only account has no usable local password until its owner sets one.
export const SOCIAL_ONLY_PASSWORD='oauth-only';
export const initialPasswordError=(next:unknown,confirmation:unknown):string|null=>!validCurrentPassword(next)?'Kata sandi baru harus 12–128 karakter.':next!==confirmation?'Konfirmasi kata sandi baru tidak cocok.':null;
export const validCurrentPassword=(value:unknown):value is string=>typeof value==='string'&&value.length>=12&&value.length<=128;
export function passwordChangeError(current:unknown,next:unknown,confirmation:unknown):string|null{
 if(!validCurrentPassword(current))return 'Masukkan kata sandi saat ini.';
 if(!validCurrentPassword(next))return 'Kata sandi baru harus 12–128 karakter.';
 if(next===current)return 'Pilih kata sandi yang berbeda dari sebelumnya.';
 if(next!==confirmation)return 'Konfirmasi kata sandi baru tidak cocok.';
 return null;
}

export function normalizeDisplayName(value:unknown):string|null|undefined{
 if(typeof value!=='string'||/[\x00-\x1f\x7f]/.test(value))return undefined;
 const name=value.trim();if([...name].length>80)return undefined;
 return name||null;
}
