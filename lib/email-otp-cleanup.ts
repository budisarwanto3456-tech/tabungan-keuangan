import {neon} from '@neondatabase/serverless';
export async function cleanupEmailChallenges(databaseUrl:string){
 const sql=neon(databaseUrl);
 const rows=await sql`SELECT to_regclass('public.finora_email_challenges') IS NOT NULL AS ready`;
 if(rows[0]?.ready)await sql`DELETE FROM public.finora_email_challenges WHERE expires_at<=now()`;
}
