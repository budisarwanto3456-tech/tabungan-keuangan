import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import Landing from './landing/landing';
import './landing/landing.css';

// The public root must never be served from a cached version of the app shell.
export const dynamic = 'force-dynamic';

export const metadata:Metadata={
 metadataBase:new URL('https://finoraa.id'),
 title:'Finora — Kelola uang dengan lebih cerdas',
 description:'Catat transaksi, kelola rekening, anggaran, tabungan, dan pantau arus kas pribadi dari satu tempat.',
 alternates:{canonical:'/'},
 openGraph:{title:'Finora — Your money, in focus.',description:'Pencatatan keuangan pribadi yang lebih mudah dan terarah.',type:'website',locale:'id_ID',url:'https://finoraa.id/',images:[{url:'/brand/landing/hero.webp',width:1200,height:900,alt:'Finora personal finance'}]},
 robots:{index:true,follow:true}
};

type Search=Record<string,string|string[]|undefined>;
export default async function Home({searchParams}:{searchParams:Promise<Search>}){
 const params=await searchParams;
 // Older OAuth/passkey callbacks and push notifications still target the old root.
 // Forward them without changing the origin or dropping their query parameters.
 if(params.authResult!==undefined||params.notifications==='1'||(Array.isArray(params.notifications)&&params.notifications.includes('1'))){
  const query=new URLSearchParams();
  for(const [key,value] of Object.entries(params))for(const item of Array.isArray(value)?value:value===undefined?[]:[value])query.append(key,item);
  redirect('/app?'+query.toString());
 }
 return <Landing/>;
}
