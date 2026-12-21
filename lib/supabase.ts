// Optional cloud adapter; deliberately not invoked by the demo/local application.
import { createClient } from '@supabase/supabase-js';
export function createFinanceClient() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 return url && key ? createClient(url,key) : null;
}
export async function readWorkspace() {
 const client=createFinanceClient();
 if(!client) throw new Error('Supabase not configured');
 const {data:{user}}=await client.auth.getUser();
 if(!user) throw new Error('Sign in required');
 const {data,error}=await client.from('finance_workspaces').select('data,revision').eq('user_id',user.id).maybeSingle();
 if(error) throw error;
 return data;
}
