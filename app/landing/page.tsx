import {permanentRedirect} from 'next/navigation';

type Search=Record<string,string|string[]|undefined>;
export default async function LegacyLanding({searchParams}:{searchParams:Promise<Search>}){
 const params=await searchParams;
 const query=new URLSearchParams();
 for(const [key,value] of Object.entries(params))for(const item of Array.isArray(value)?value:value===undefined?[]:[value])query.append(key,item);
 permanentRedirect('/'+(query.size?'?'+query.toString():''));
}
