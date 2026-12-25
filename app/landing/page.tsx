import type {Metadata} from 'next';
import Landing from './landing';
import './landing.css';
export const metadata:Metadata={
 metadataBase:new URL('https://finora.budisarwanto3456.workers.dev'),
 title:'Finora — Kelola uang dengan lebih cerdas',
 description:'Catat transaksi, kelola rekening, anggaran, tabungan, dan pantau arus kas pribadi dari satu tempat.',
 openGraph:{title:'Finora — Your money, in focus.',description:'Pencatatan keuangan pribadi yang lebih mudah dan terarah.',type:'website',locale:'id_ID',images:[{url:'/brand/landing/hero.webp',width:1200,height:900,alt:'Finora personal finance'}]},
 robots:{index:true,follow:true}
};
export default function LandingPage(){return <Landing/>}
