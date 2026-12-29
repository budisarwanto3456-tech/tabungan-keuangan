import type {MetadataRoute} from 'next';
// Preserve the installed app identity and start URL; leave the marketing root outside its scope.
export const dynamic = 'force-dynamic';
export default function manifest():MetadataRoute.Manifest{return {id:'/',name:'Finora — Personal Finance',short_name:'Finora',description:'Kelola keuangan pribadi dengan lebih cerdas.',start_url:'/app',scope:'/app',display:'standalone',background_color:'#fdfdfd',theme_color:'#fdfdfd',lang:'id',icons:[{src:'/brand/logo-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/brand/logo-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/brand/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]}}
