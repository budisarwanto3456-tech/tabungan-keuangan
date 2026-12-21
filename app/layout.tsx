import './globals.css';
import type {Metadata} from 'next';
export const metadata:Metadata={title:'Finora — Personal Finance',description:'Kelola keuangan dengan lebih cerdas.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="id"><body>{children}</body></html>}
