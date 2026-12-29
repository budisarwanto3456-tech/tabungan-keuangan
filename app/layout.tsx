import './globals.css';
import './redesign.css';
import './mobile-refresh.css';
import './scanner-refresh.css';
import './performance.css';
import './finora-motion.css';
import './cash-flow.css';
import './feature-icons.css';
import './transaction-art.css';
import './auth-recovery.css';
import './liquid-glass.css';
import './desktop-layout.css';
import './release-polish.css';
import './runtime-performance.css';
import {ThemeProvider} from './theme-preference';
import type {Metadata,Viewport} from 'next';
import {PwaRegistration} from './pwa';
export const metadata:Metadata={title:'Finora — Personal Finance',description:'Kelola keuangan dengan lebih cerdas.',manifest:'/manifest.webmanifest',icons:{icon:[{url:'/brand/favicon.png',sizes:'32x32',type:'image/png'},{url:'/brand/logo-192.png',sizes:'192x192',type:'image/png'}],apple:'/brand/apple-touch.png'},appleWebApp:{capable:true,statusBarStyle:'black-translucent',title:'Finora'}};
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#fdfdfd'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="id" style={{backgroundColor:"#fdfdfd"}}><body><ThemeProvider><PwaRegistration/>{children}</ThemeProvider></body></html>}




