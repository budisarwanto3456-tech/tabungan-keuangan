import {createHash,randomBytes} from 'node:crypto';
export type Provider='google'|'github';
export const isProvider=(v:unknown):v is Provider=>v==='google'||v==='github';
export const token=()=>randomBytes(32).toString('base64url');
export const pkce=(verifier:string)=>createHash('sha256').update(verifier).digest('base64url');
export const authOrigin=(requestOrigin:string,configured:string|undefined,production:boolean)=>{
 const origin=configured||requestOrigin;
 try{const u=new URL(origin);if(u.origin!==origin||requestOrigin!==origin||(!production&&u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='localhost'))||(production&&u.protocol!=='https:'))return null;return origin}catch{return null}
};
export function providerConfig(provider:Provider){
 const id=(provider==='google'?process.env.GOOGLE_CLIENT_ID:process.env.GITHUB_CLIENT_ID)?.trim();
 const secret=(provider==='google'?process.env.GOOGLE_CLIENT_SECRET:process.env.GITHUB_CLIENT_SECRET)?.trim();
 if(!id||!secret)return null;
 return provider==='google'?{id,secret,authorize:'https://accounts.google.com/o/oauth2/v2/auth',exchange:'https://oauth2.googleapis.com/token',profile:'https://openidconnect.googleapis.com/v1/userinfo',scope:'openid email'}:{id,secret,authorize:'https://github.com/login/oauth/authorize',exchange:'https://github.com/login/oauth/access_token',profile:'https://api.github.com/user',scope:'user:email'};
}
export function authorizationUrl(provider:Provider,config:NonNullable<ReturnType<typeof providerConfig>>,origin:string,state:string,verifier:string){
 const url=new URL(config.authorize);
 url.search=new URLSearchParams({client_id:config.id,redirect_uri:origin+'/api/auth-methods',response_type:'code',state,code_challenge:pkce(verifier),code_challenge_method:'S256',...(config.scope?{scope:config.scope}:{}),...(provider==='google'?{prompt:'select_account'}:{})}).toString();
 return url.toString();
}
export function verifiedEmail(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const email=value.trim().toLowerCase();return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;
}
export function githubVerifiedEmail(value:unknown):string|null{
 if(!Array.isArray(value))return null;
 const primary=value.find(x=>x?.verified===true&&x?.primary===true);return verifiedEmail(primary?.email);
}
export type ProviderIdentity={subject:string;label:string;email?:string};
export function providerIdentity(provider:Provider,value:any):ProviderIdentity|null{
 if(provider==='google'&&typeof value?.sub==='string'&&value.sub.length>0&&value.sub.length<=255&&value.email_verified===true&&verifiedEmail(value.email))return {subject:value.sub,label:verifiedEmail(value.email)!,email:verifiedEmail(value.email)!};
 if(provider==='github'&&Number.isSafeInteger(value?.id)&&value.id>0&&typeof value.login==='string'&&value.login.length>0&&value.login.length<=100)return {subject:String(value.id),label:value.login};
 return null;
}
// Provider errors are deliberately reduced to fixed categories; never log codes/tokens/PII.
function exchangeFailure(provider:Provider,stage:string,status?:number,category?:string):never{
 console.warn('Finora OAuth provider',provider,stage,status??0,category??'unknown');
 throw Error('OAuth provider verification failed');
}
function providerError(value:unknown){
 return typeof value==='string'&&['invalid_client','invalid_grant','invalid_request','invalid_scope','unauthorized_client','incorrect_client_credentials','bad_verification_code','redirect_uri_mismatch','invalid_code_verifier','unsupported_grant_type','access_denied'].includes(value)?value:'other';
}
function transportError(e:unknown){
 if(!(e instanceof Error))return 'other';
 if(e.name==='AbortError'||e.name==='TimeoutError')return e.name;
 // Match only fixed categories: do not log raw error strings or causes.
 const m=e.message.toLowerCase();
 if(m.includes('cache'))return 'cache-option';
 if(m.includes('redirect'))return 'redirect';
 if(m.includes('body')||m.includes('stream')||m.includes('duplex'))return 'request-body';
 if(m.includes('network')||m.includes('connection')||m.includes('fetch failed')||m.includes('failed to fetch'))return 'network';
 if(m.includes('invalid url')||m.includes('parse url'))return 'request-url';
 if(m.includes('header'))return 'header';
 if(m.includes('unsupported')||m.includes('not implemented'))return 'unsupported';
 return ['TypeError','NetworkError'].includes(e.name)?e.name:'other';
}
export async function exchangeIdentity(provider:Provider,origin:string,code:string,verifier:string){
 const c=providerConfig(provider);if(!c)throw Error('provider unavailable');
 const resp=await fetch(c.exchange,{method:'POST',redirect:'manual',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded','User-Agent':'Finora','Cache-Control':'no-store'},body:new URLSearchParams({client_id:c.id,client_secret:c.secret,code,code_verifier:verifier,redirect_uri:origin+'/api/auth-methods',grant_type:'authorization_code'}).toString(),cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(e=>exchangeFailure(provider,'token-transport',undefined,transportError(e)));
 if(resp.status>=300&&resp.status<400)exchangeFailure(provider,'token-redirect',resp.status);
 const body=await resp.json().catch(()=>exchangeFailure(provider,'token-json',resp.status)) as any;if(!resp.ok||typeof body?.access_token!=='string'||!body?.access_token||body?.error)exchangeFailure(provider,'token-rejected',resp.status,providerError(body?.error));
 const profile=await fetch(c.profile,{headers:{Authorization:'Bearer '+body.access_token,Accept:'application/json','User-Agent':'Finora'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(e=>exchangeFailure(provider,'profile-transport',undefined,transportError(e)));
 if(profile.status>=300&&profile.status<400)exchangeFailure(provider,'profile-redirect',profile.status);
 if(!profile.ok)exchangeFailure(provider,'profile-rejected',profile.status);
 const identity=providerIdentity(provider,await profile.json().catch(()=>exchangeFailure(provider,'profile-json',profile.status)));if(!identity)exchangeFailure(provider,'identity-not-verified');
 if(provider==='github'){
  // Read only the verified primary email; no repository scopes are requested.
  // Existing linked identities can still sign in if the email endpoint is unavailable.
  try{const emails=await fetch('https://api.github.com/user/emails',{headers:{Authorization:'Bearer '+body.access_token,Accept:'application/json','User-Agent':'Finora'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});if(emails.ok){const email=githubVerifiedEmail(await emails.json());if(email)identity.email=email}}catch{/* New accounts require verified email; linked identities do not. */}
 }
 return identity;
}
