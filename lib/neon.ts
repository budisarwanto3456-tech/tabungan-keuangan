import {Pool, PoolClient} from '@neondatabase/serverless';
import {createHash,randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {NextRequest,NextResponse} from 'next/server';

export const db=()=>{if(!process.env.DATABASE_URL)throw new Error('Database belum dikonfigurasi');return new Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:8000,idleTimeoutMillis:10000})};
export const MODULES={accounts:'finora_accounts',tx:'finora_transactions',goals:'finora_goals',budgets:'finora_budgets',debts:'finora_debts',assets:'finora_assets',events:'finora_events',wish:'finora_wishlist'} as const;
export const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export const sameOrigin=(r:NextRequest)=>{
 const origin=r.headers.get('origin');
 const primary=process.env.FINORA_APP_ORIGIN||r.nextUrl.origin;
 const additional=process.env.FINORA_ADDITIONAL_APP_ORIGIN;
 return origin===primary||Boolean(additional&&origin===additional&&r.nextUrl.origin===additional);
};
export const digest=(v:string)=>createHash('sha256').update(v).digest('hex');
const scrypt=promisify(scryptCallback);
export async function hashPassword(password:string){const salt=randomBytes(16).toString('hex');const h=await scrypt(password,salt,64) as Buffer;return salt+':'+h.toString('hex')}
export async function verifyPassword(password:string,hash:string){const [salt,hex]=hash.split(':');if(!salt||!hex||hex.length!==128)return false;const derived=await scrypt(password,salt,64) as Buffer;return timingSafeEqual(derived,Buffer.from(hex,'hex'))}
export function safeEqual(a:string,b:string){return timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)))}
export async function currentUser(r:NextRequest,client:Pool|PoolClient){const token=r.cookies.get('finora_session')?.value;if(!token||token.length!==64)return null;const res=await client.query('SELECT u.id,u.email,u.display_name AS "displayName" FROM finora_sessions s JOIN finora_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',[digest(token)]);return res.rows[0] as {id:string,email:string,displayName:string|null}|undefined}
export async function newSession(userId:string,pool:Pool|PoolClient){const token=randomBytes(32).toString('hex');await pool.query("INSERT INTO finora_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '7 days')",[digest(token),userId]);return token}
export const sessionCookie=(res:NextResponse,token:string,expires=false)=>res.cookies.set('finora_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:expires?0:604800});
export async function throttle(key:string,pool:Pool){const {rows}=await pool.query("INSERT INTO finora_login_limits(key) VALUES($1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN finora_login_limits.window_start < now()-interval '15 minutes' THEN 1 ELSE finora_login_limits.hits+1 END,window_start=CASE WHEN finora_login_limits.window_start < now()-interval '15 minutes' THEN now() ELSE finora_login_limits.window_start END RETURNING hits",[digest(key)]);return rows[0].hits<=10}
export const newId=()=>randomUUID();
