'use client';
import {useEffect,useRef,useState,type RefObject,type ReactNode} from 'react';
import {ArrowDownLeft,ArrowUpRight,ArrowRight,Wallet,ScanLine,Mic,ChartNoAxesCombined,Target,ShieldCheck,CalendarDays,ChevronDown,Check,Smartphone,Menu,X,Layers3,TrendingUp,Eye,ArrowLeftRight,Plus,Bell,Home,UserRound,ReceiptText,Signal,Wifi,BatteryFull} from 'lucide-react';

type Language='id'|'en';
const copy={
 id:{
 nav:['Fitur','Cara kerja','FAQ'],open:'Buka Finora',heroLabel:'KEUANGAN PRIBADI, LEBIH CERDAS',heroTitle:['Uangmu,','lebih terarah.'],heroText:'Kenali ke mana uangmu pergi, catat tanpa ribet, dan capai tujuan finansialmu. Semua rekening dan rencana dalam satu tempat.',heroCta:'Mulai kelola uang',secondary:'Jelajahi fitur',heroNote:'Akses melalui HP atau laptop, satu akun.',safe:'Aman dibelanjakan',example:'Ilustrasi data',today:'Hari ini',featuresTitle:'Satu tempat untuk semua cerita uangmu.',featuresText:'Dari pengeluaran sehari-hari hingga impian jangka panjang, Finora membantu kamu memahami keuangan dengan cara yang sederhana.',features:[
 ['Catat tanpa ribet','Foto struk, ucapkan transaksi, atau catat manual. Finora membantu membaca detail dan menyiapkan catatan.'],
 ['Semua rekening, satu layar','Pantau saldo bank, e-wallet, dan uang tunai. Catat transfer tanpa menghitungnya sebagai pengeluaran.'],
 ['Bagaimana uangmu bergerak?','Lihat pemasukan dan pengeluaran melalui grafik arus kas yang mudah dipahami.'],
 ['Rencanakan masa depan','Buat target tabungan, anggaran, wishlist, kalender, dan pantau progres setiap tujuan.'],
 ['Smart Insight','Kenali pola belanja, lihat indikator dan minta analisis AI berdasarkan ringkasan keuangan.']
 ],
 dashboardLabel:'LIHAT KEUANGAN LEBIH JELAS',dashboardTitle:'Pahami angka.\nAmbil kendali.',dashboardText:'Beranda yang menampilkan hal terpenting: total saldo, pemasukan, pengeluaran, dan arus kas. Tanpa berlebihan.',balance:'Total saldo',income:'Pemasukan',expense:'Pengeluaran',cashflow:'Arus kas',account:'Rekening saya',recent:'Transaksi terakhir',home:'Beranda',transactions:'Transaksi',scan:'Scan',accounts:'Rekening',profile:'Akun',coffee:'Beli kopi',salary:'Gaji bulanan',groceries:'Belanja harian',saving:'Target tabungan',monthly:'Bulan ini',months:['Jan','Feb','Mar','Apr','Mei','Jun'],receipt:'Scan struk',voice:'Catat suara',scanLine:'Beli kopi 32 ribu pakai BRI',scanStatus:'Hasil siap diperiksa',goals:['Dana darurat','Liburan','Gadget'],stepsTitle:'Mulai dengan tiga langkah.',steps:[
 ['Siapkan rekening','Tambahkan bank, dompet digital, atau saldo tunai yang kamu kelola.'],['Catat setiap transaksi','Pakai kamera, suara, atau input manual sesuai kebiasaanmu.'],['Lihat arah keuanganmu','Pantau progres, atur anggaran, dan mulai menabung dengan tujuan.']],
 secureTitle:'Privasi dan kendali tetap milikmu.',secureText:'Finora membantu mencatat, bukan mengakses atau memindahkan uang di bankmu. Kamu mengelola catatan dengan akun pribadi dan bisa mengekspor data keuangan.',securePoints:['Tidak meminta PIN perbankan','Contoh tampilan menggunakan data ilustrasi','Koreksi catatan sebelum menyimpan jika hasil kurang jelas'],faqTitle:'Punya pertanyaan?',faq:[
 ['Apakah Finora tersedia di HP?','Ya. Finora adalah web app yang responsif dan bisa dipasang sebagai PWA dari browser yang mendukung.'],
 ['Apakah Finora terhubung langsung dengan rekening bank?','Tidak. Finora adalah aplikasi pencatatan keuangan pribadi. Rekening dan transaksi dikelola melalui catatan pengguna; tidak melakukan pembayaran atau memindahkan dana.'],
 ['Bagaimana cara scan struk atau catat suara?','Buka halaman Scan, pilih kamera, galeri, atau mikrofon. Akurasi bergantung pada kualitas foto, suara, browser, dan data yang tersedia. Hasil yang belum jelas dapat diperiksa sebelum disimpan.'],
 ['Apakah bisa digunakan di beberapa perangkat?','Masuk dengan akun Finora yang sama untuk mengakses data yang sudah tersinkron. Koneksi internet diperlukan untuk sinkronisasi.'],
 ['Bagaimana cara membuat akun?','Buka Finora dan pilih Daftar. Pendaftaran saat ini memerlukan kode undangan.']
 ],ctaTitle:'Mulai lebih sadar dengan uangmu.',ctaText:'Satu langkah kecil hari ini, kebiasaan finansial yang lebih baik besok.',footer:'Pencatatan keuangan pribadi, bukan layanan perbankan atau nasihat investasi.',language:'Bahasa',illustration:'Ilustrasi produk · bukan saldo pengguna',menu:'Menu',close:'Tutup'},
 en:{
 nav:['Features','How it works','FAQ'],open:'Open Finora',heroLabel:'SMARTER PERSONAL FINANCE',heroTitle:['Your money,','in focus.'],heroText:'See where your money goes, record transactions effortlessly, and work towards your goals. All your accounts and plans in one place.',heroCta:'Start managing money',secondary:'Explore features',heroNote:'Access from your phone or laptop with one account.',safe:'Safe to spend',example:'Illustrative data',today:'Today',featuresTitle:'One home for your whole money story.',featuresText:'From everyday spending to long-term dreams, Finora helps you understand your money in a simpler way.',features:[
 ['Record without the hassle','Scan a receipt, speak a transaction, or enter it manually. Finora helps read details and prepare your records.'],
 ['All accounts, one screen','Track bank accounts, digital wallets, and cash. Record transfers without counting them as spending.'],
 ['See how money moves','Understand income and expenses with intuitive cash flow charts.'],
 ['Plan for the future','Set savings goals, budgets, wishlists, calendars, and track your progress.'],
 ['Smart Insight','Discover spending patterns, review indicators, and request AI analysis based on a financial summary.']
 ],dashboardLabel:'SEE YOUR MONEY MORE CLEARLY',dashboardTitle:'Understand the numbers.\nTake control.',dashboardText:'A dashboard that shows what matters: total balance, income, expenses, and cash flow. Nothing overwhelming.',balance:'Total balance',income:'Income',expense:'Expenses',cashflow:'Cash flow',account:'My accounts',recent:'Recent transactions',home:'Home',transactions:'Transactions',scan:'Scan',accounts:'Accounts',profile:'Account',coffee:'Coffee',salary:'Monthly salary',groceries:'Groceries',saving:'Savings goals',monthly:'This month',months:['Jan','Feb','Mar','Apr','May','Jun'],receipt:'Scan receipt',voice:'Voice entry',scanLine:'Beli kopi 32 ribu pakai BRI',scanStatus:'Ready to review',goals:['Emergency fund','Vacation','Gadget'],stepsTitle:'Get started in three steps.',steps:[
 ['Set up your accounts','Add the bank accounts, digital wallets, or cash balances you manage.'],['Record transactions','Use your camera, voice, or manual input according to your routine.'],['See your financial progress','Track goals, set budgets, and build a savings habit.']],secureTitle:'Your privacy. Your control.',secureText:'Finora helps you record your money, not access or move funds in your bank. Manage your records with a personal account and export your financial data.',securePoints:['No banking PIN required','Product previews use illustrative data','Review unclear results before saving'],faqTitle:'Have questions?',faq:[
 ['Is Finora available on mobile?','Yes. Finora is a responsive web app that can be installed as a PWA on supported browsers.'],
 ['Does Finora connect directly to bank accounts?','No. Finora is a personal finance recorder. Accounts and transactions are managed through user records; it does not make payments or transfer funds.'],
 ['How do receipt scanning and voice entry work?','Open Scan and choose camera, gallery, or Indonesian voice entry. Accuracy depends on photo and audio quality, browser, and information available. Unclear results can be reviewed before saving.'],
 ['Can I use it across devices?','Sign in with the same Finora account to access synchronized data. An internet connection is needed to sync.'],
 ['How can I create an account?','Open Finora and choose Sign up. Registration currently requires an invitation code.']
 ],ctaTitle:'Make money more mindful.',ctaText:'One small step today, better financial habits tomorrow.',footer:'Personal finance tracking, not a banking service or investment advice.',language:'Language',illustration:'Product illustration · not user balances',menu:'Menu',close:'Close'}
} as const;

function Logo(){return <a href="#top" className="fl-logo" aria-label="Finora"><img src="/brand/logo-192.png" alt="" width={38} height={38}/><span>finora<span className="fl-lime-dot">.</span></span></a>}
function Clay({index}:{index:number}){return <span className="fl-clay" aria-hidden="true" style={{backgroundPosition:`${index%4*100/3}% ${Math.floor(index/4)*50}%`}}/>}
function Chart({t,compact=false}:{t:typeof copy[Language];compact?:boolean}){
 const amounts=[42,63,49,85,65,95],spent=[29,40,32,57,42,58];
 return <div className={'fl-chart '+(compact?'fl-chart-compact':'')}><div className="fl-mini-heading"><strong>{t.cashflow}</strong><span>{t.monthly}</span></div><div className="fl-chart-key"><span><i/>{t.income}</span><span><i/>{t.expense}</span></div><div className="fl-chart-bars">{amounts.map((v,i)=><div key={i}><div className="fl-bar-pair"><i style={{height:v+'%'}}/><i style={{height:spent[i]+'%'}}/></div><small>{t.months[i]}</small></div>)}</div></div>
}
function IPhoneFrame({children,className=''}:{children:ReactNode;className?:string}){
 return <div className={'fl-iphone '+className}><div className="fl-iphone-display"><div className="fl-iphone-status" aria-hidden="true"><span>9:41</span><i className="fl-iphone-island"/><span className="fl-iphone-status-icons"><Signal size={12}/><Wifi size={12}/><BatteryFull size={15}/></span></div>{children}<div className="fl-iphone-home" aria-hidden="true"><i/></div></div></div>
}

function Dashboard({t}:{t:typeof copy[Language]}){
 const nav=[[Home,t.home],[ReceiptText,t.transactions],[ScanLine,t.scan],[Wallet,t.accounts],[UserRound,t.profile]] as const;
 return <div className="fl-dashboard" aria-label={t.illustration}><div className="fl-dash-head"><div className="fl-dash-brand"><img src="/brand/logo-192.png" alt="" width={28} height={28}/><strong>Finora</strong></div><div className="fl-dash-head-right"><Bell size={14}/><span>F</span></div></div><div className="fl-dash-content"><div className="fl-dash-greet"><strong>{t.home}</strong><small>{t.monthly}</small></div><div className="fl-balance"><span>{t.balance} <Eye size={14}/></span><strong>Rp12.480.000</strong><small>● 3 {t.accounts.toLowerCase()}</small></div><div className="fl-dash-stats"><div><span><ArrowDownLeft size={13}/>{t.income}</span><b>Rp5.700.000</b></div><div><span><ArrowUpRight size={13}/>{t.expense}</span><b>Rp2.450.000</b></div></div><Chart t={t}/><div className="fl-dash-trans"><div className="fl-mini-heading"><strong>{t.recent}</strong><span>{t.today}</span></div>{[[0,t.coffee,'−Rp32.000'],[3,t.salary,'+Rp5.700.000']].map(([i,n,v])=><div className="fl-dash-entry" key={String(n)}><Clay index={Number(i)}/><span>{n}</span><b className={String(v).startsWith('+')?'in':'out'}>{v}</b></div>)}</div></div><div className="fl-dash-nav">{nav.map(([Icon,label],i)=><span key={label} className={i===2?'scan':i===0?'selected':''}><Icon size={17}/><small>{label}</small></span>)}</div></div>
}
function FeatureScan({t,realistic=false}:{t:typeof copy[Language];realistic?:boolean}){
 return <div className="fl-scan-demo" aria-hidden="true"><div className="fl-scan-frame">{realistic?<img className="fl-story-receipt" src="/brand/landing/receipt-coffee.webp" alt="" width={433} height={720} loading="lazy" decoding="async"/>:<div className="fl-paper"><strong>FINORA</strong><i/><i/><i/><i/><div>Rp32.000</div></div>}<div className="fl-corner top-left"/><div className="fl-corner top-right"/><div className="fl-corner bottom-left"/><div className="fl-corner bottom-right"/><div className="fl-scan-line"/></div><div className="fl-voice-demo"><span><Mic size={19}/></span><div><b>{t.voice}</b><small>{t.scanLine}</small></div><Check size={18}/></div></div>
}
function Accounts({t}:{t:typeof copy[Language]}){
 return <div className="fl-accounts-demo" aria-hidden="true"><div className="fl-wallet-card fl-bank"><img src="/brand/institutions/bri.svg" alt="" width={52} height={30}/><Wallet size={19}/><small>{t.balance}</small><strong>Rp6.450.000</strong></div><div className="fl-wallet-card fl-ewallet"><img src="/brand/institutions/gopay.svg" alt="" width={56} height={28}/><Wallet size={19}/><small>{t.balance}</small><strong>Rp1.280.000</strong></div></div>
}
function Goals({t}:{t:typeof copy[Language]}){
 return <div className="fl-goals-demo" aria-hidden="true">{t.goals.map((name,i)=><div key={name}><img src={'/brand/goals/'+['emergency','vacation','gadget'][i]+'.webp'} alt="" width={36} height={36} loading="lazy" decoding="async"/><span><strong>{name}</strong><i><em style={{width:[68,42,84][i]+'%'}}/></i></span><b>{[68,42,84][i]}%</b></div>)}</div>
}

// Five native-scroll feature previews. All examples are illustrative.
const featureIds=['feature-capture','feature-accounts','feature-cashflow','feature-goals','feature-insight'];
const featureIcons=[ScanLine,Layers3,ChartNoAxesCombined,Target,TrendingUp];
const storyDetails={
 id:[
 {tags:['Scan struk','Catat suara','Input manual'],label:'Hasil siap diperiksa',value:'Rp32.000',note:'Belanja kopi'},
 {tags:['Bank','E-wallet','Transfer'],label:'Total dua rekening',value:'Rp7.730.000',note:'BRI + GoPay'},
 {tags:['Pemasukan','Pengeluaran','Laporan'],label:'Pemasukan bulan ini',value:'+Rp5.700.000',note:'Arus kas bulanan'},
 {tags:['Tabungan','Anggaran','Wishlist'],label:'Target aktif',value:'3 target',note:'Pantau progres'},
 {tags:['Safe to spend','Pola belanja','Analisis AI'],label:'Aman dibelanjakan',value:'Rp3.250.000',note:'Ilustrasi ringkasan'}
 ],
 en:[
 {tags:['Receipt scan','Voice entry','Manual input'],label:'Ready to review',value:'Rp32.000',note:'Coffee purchase'},
 {tags:['Banks','E-wallets','Transfers'],label:'Two-account balance',value:'Rp7.730.000',note:'BRI + GoPay'},
 {tags:['Income','Expenses','Reports'],label:'Income this month',value:'+Rp5.700.000',note:'Monthly cash flow'},
 {tags:['Savings','Budgets','Wishlists'],label:'Active goals',value:'3 goals',note:'Track progress'},
 {tags:['Safe to spend','Spending patterns','AI analysis'],label:'Safe to spend',value:'Rp3.250.000',note:'Sample summary'}
 ]
} as const;
function FeatureStory({t,lang}:{t:typeof copy[Language];lang:Language}){
 // One sticky stage and one composited track. Geometry is measured only on
 // resize; scrolling reads the section's position and writes one transform.
 const story=useRef<HTMLDivElement>(null),track=useRef<HTMLDivElement>(null),probe=useRef<HTMLSpanElement>(null);
 const [pinned,setPinned]=useState(false);
 const initialAnchor=useRef(false);
 const details=storyDetails[lang];
 useEffect(()=>{
  const root=story.current,strip=track.current,viewport=probe.current;
  if(!root||!strip||!viewport)return;
  const cards=Array.from(strip.querySelectorAll<HTMLElement>('.fl-story-step'));
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,visible=true,enabled=false,pitch=0,stride=0,stickyTop=0,lastOffset=NaN;
  let geometryKey='';
  const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
  const paint=()=>{
   frame=0;
   if(!enabled||!visible||document.hidden||!stride)return;
   const raw=clamp((stickyTop-root.getBoundingClientRect().top)/stride,0,cards.length-1);
   const index=Math.floor(raw);
   // Hold each card in the reading position, then slide into the next one.
   const fraction=clamp((raw-index-.15)/.70,0,1);
   const position=index+fraction*fraction*(3-2*fraction);
   const offset=Math.round(-position*pitch*10)/10;
   if(offset===lastOffset)return;
   lastOffset=offset;
   strip.style.transform=`translate3d(0,${offset}px,0)`;
  };
  const schedule=()=>{
   if(enabled&&visible&&!document.hidden&&!frame)frame=requestAnimationFrame(paint);
  };
  const measure=()=>{
   const height=viewport.offsetHeight||window.innerHeight;
   // Equal-height grid rows remain intrinsic; no scroll-time card measurement.
   const card=Math.max(0,...cards.map(node=>node.offsetHeight));
   const gap=parseFloat(getComputedStyle(strip).rowGap)||0;
   const peek=Math.min(64,Math.floor((height-card)/2-gap));
   const next=!reduce.matches&&height>560&&card>0&&peek>=22;
   if(next){
    const stageHeight=card+2*(gap+peek);
    pitch=card+gap;stride=pitch;stickyTop=Math.max(0,(height-stageHeight)/2);
    const key=[card,gap,peek,stageHeight,stickyTop,stride].join(':');
    if(key!==geometryKey){
     geometryKey=key;
     root.style.setProperty('--story-pinned-card',card+'px');
     root.style.setProperty('--story-peek',peek+'px');
     root.style.setProperty('--story-stage-height',stageHeight+'px');
     root.style.setProperty('--story-sticky-top',stickyTop+'px');
     root.style.setProperty('--story-stride',stride+'px');
     root.style.setProperty('--story-length',(stageHeight+(cards.length-1)*stride)+'px');
     lastOffset=NaN;
    }
   }
   if(enabled!==next){
    enabled=next;setPinned(next);lastOffset=NaN;
    if(!enabled){
     if(frame)cancelAnimationFrame(frame);frame=0;
     strip.style.removeProperty('transform');
    }
   }
   schedule();
  };
  // Observe only responsive content and a stable small-viewport height, not
  // the transformed cards. Mobile browser toolbar movement does not resize it.
  const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;
  if(resize){resize.observe(strip);resize.observe(viewport)}
  else window.addEventListener('resize',measure,{passive:true});
  const intersection=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(([entry])=>{
   visible=entry.isIntersecting;
   if(visible)schedule();
   else if(frame){cancelAnimationFrame(frame);frame=0}
  },{rootMargin:'100px 0px'}):null;
  intersection?.observe(root);
  const onVisibility=()=>{if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0}else schedule()};
  window.addEventListener('scroll',schedule,{passive:true});
  reduce.addEventListener('change',measure);
  document.addEventListener('visibilitychange',onVisibility);
  measure();
  return()=>{
   resize?.disconnect();intersection?.disconnect();
   if(!resize)window.removeEventListener('resize',measure);
   window.removeEventListener('scroll',schedule);
   reduce.removeEventListener('change',measure);document.removeEventListener('visibilitychange',onVisibility);
   if(frame)cancelAnimationFrame(frame);strip.style.removeProperty('transform');
  };
 },[]);
 useEffect(()=>{
  if(!pinned||initialAnchor.current)return;
  initialAnchor.current=true;
  const hash=window.location.hash.slice(1);
  if(!featureIds.includes(hash))return;
  const frame=requestAnimationFrame(()=>document.getElementById(hash)?.scrollIntoView({block:'start',behavior:'auto'}));
  return()=>cancelAnimationFrame(frame);
 },[pinned]);
 return <section className="fl-container fl-section fl-story-section" id="features">
  <header className="fl-story-heading"><h2>{t.featuresTitle}</h2><p>{t.featuresText}</p></header>
  <div className="fl-story" ref={story} data-pinned={pinned}>
   <span className="fl-story-viewport-probe" ref={probe} aria-hidden="true"/>
   <div className="fl-story-stage">
    <div className="fl-story-track" ref={track}>
    {t.features.map(([title,description],i)=>{const Icon=featureIcons[i],detail=details[i];return <article key={i} id={pinned?undefined:featureIds[i]} className={'fl-story-step fl-story-step-'+i}>
     <div className="fl-story-glow" aria-hidden="true"/>
     <div className="fl-story-scene-copy"><span className="fl-feature-icon"><Icon size={28}/></span><h3>{title}</h3><p>{description}</p><div className="fl-story-tags">{detail.tags.map(tag=><span key={tag}>{tag}</span>)}</div></div>
     <div className="fl-story-visual" aria-label={title}>
      <div className="fl-story-visual-content">{i===0?<FeatureScan t={t} realistic/>:i===1?<Accounts t={t}/>:i===2?<Chart compact t={t}/>:i===3?<Goals t={t}/>:<img className="fl-story-insight-art" src="/brand/landing/insight.webp" width={800} height={600} alt="" loading="lazy" decoding="async"/>}</div>
      <div className="fl-story-metric" aria-hidden="true"><span className="fl-story-metric-icon">{i===0?<Check size={20}/>:i===1?<Wallet size={20}/>:i===2?<ArrowDownLeft size={20}/>:i===3?<Target size={20}/>:<TrendingUp size={20}/>}</span><div><small>{detail.label}</small><strong>{detail.value}</strong><span>{detail.note}</span></div></div>
      <small className="fl-story-demo">{t.example}</small>
     </div>
    </article>})}
    </div>
    <div className="fl-story-edge" aria-hidden="true"/>
   </div>
   {pinned&&<div className="fl-story-rail" aria-hidden="true">{featureIds.map((id,i)=><span className="fl-story-slot" id={id} key={id} style={{top:`calc(${i} * var(--story-stride))`}}/>)}</div>}
  </div>
  <p className="fl-demo-note">{t.illustration}</p>
 </section>
}

// Product previews are illustrative; never access authenticated finance data.
function ProductShowcase({t,lang}:{t:typeof copy[Language];lang:Language}){
 const [slide,setSlide]=useState(0),[visible,setVisible]=useState(false),[reduced,setReduced]=useState(false),[hidden,setHidden]=useState(false);
 const preview=useRef<HTMLDivElement>(null);
 const labels=[t.home,t.transactions,t.scan,t.accounts,t.saving];
 const descriptions=[t.dashboardText,t.features[2][1],t.features[0][1],t.features[1][1],t.features[3][1]];
 const icons=[Home,ReceiptText,ScanLine,Wallet,Target];
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{setReduced(media.matches);setHidden(document.hidden)};sync();
  media.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
  const observer=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:0.15}):null;
  if(observer&&preview.current)observer.observe(preview.current);else setVisible(true);
  return()=>{observer?.disconnect();media.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync)};
 },[]);
 useEffect(()=>{if(!visible||reduced||hidden)return;const timer=window.setInterval(()=>setSlide(n=>(n+1)%5),5000);return()=>window.clearInterval(timer)},[visible,reduced,hidden,slide]);
 const select=(n:number)=>setSlide((n+5)%5);
 const isID=lang==='id';
 return <section id="product-preview" className="fl-container fl-motion-showcase" aria-label={isID?'Pratinjau aplikasi':'App preview'}>
 <div className="fl-motion-show-copy"><div className="fl-eyebrow"><span/>{isID?'JELAJAHI FINORA':'EXPLORE FINORA'}</div><h2>{isID?'Keuanganmu, dalam genggaman.':'Your money, within reach.'}</h2><div className="fl-showcase-tabs" role="group" aria-label={isID?'Pilih tampilan aplikasi':'Choose app screen'}>{labels.map((label,i)=>{const Icon=icons[i];return <button key={i} type="button" aria-pressed={slide===i} onClick={()=>select(i)}><Icon size={17}/>{label}</button>})}</div><div className="fl-showcase-description" key={slide}><h3>{labels[slide]}</h3><p>{descriptions[slide]}</p></div><a className="fl-button" href="/app">{t.open}<ArrowUpRight size={17}/></a></div>
 <div className="fl-motion-show-visual" ref={preview}><div className="fl-motion-orb"/><IPhoneFrame className="fl-motion-phone"><div className="fl-motion-screen" key={slide}>{slide===0?<Dashboard t={t}/>:<><div className="fl-dash-head"><div className="fl-dash-brand"><img src="/brand/logo-192.png" width={28} height={28} alt=""/><strong>Finora</strong></div><Bell size={17}/></div><div className="fl-motion-screen-body"><h3>{labels[slide]}</h3>{slide===1?<><div className="fl-motion-totals"><div><small>{t.income}</small><strong>+Rp5.700.000</strong></div><div><small>{t.expense}</small><strong>−Rp2.450.000</strong></div></div><div className="fl-dash-trans">{[[0,t.coffee,'−Rp32.000'],[3,t.salary,'+Rp5.700.000'],[1,t.groceries,'−Rp145.000']].map(([i,n,v])=><div className="fl-dash-entry" key={String(n)}><Clay index={Number(i)}/><span>{n}</span><b className={String(v).startsWith('+')?'in':'out'}>{v}</b></div>)}</div><Chart t={t}/></>:slide===2?<><FeatureScan t={t}/><div className="fl-motion-scan-done"><Check size={17}/>{t.scanStatus}</div></>:slide===3?<><div className="fl-balance"><span>{t.balance}</span><strong>Rp7.730.000</strong><small>{t.accounts}</small></div><Accounts t={t}/></>:<><div className="fl-balance"><span>{t.saving}</span><strong>Rp8.400.000</strong><small>{t.example}</small></div><Goals t={t}/></>}</div><div className="fl-dash-nav">{[Home,ReceiptText,ScanLine,Wallet,UserRound].map((Icon,i)=><span key={i} className={i===2?'scan':i===slide?'selected':''}><Icon size={17}/><small>{[t.home,t.transactions,t.scan,t.accounts,t.profile][i]}</small></span>)}</div></>}</div></IPhoneFrame><div className="fl-showcase-dots" role="img" aria-label={isID?`Slide ${slide+1} dari 5`:`Slide ${slide+1} of 5`}>{labels.map((_,i)=><span key={i} className={slide===i?'active':''}/>)}</div><small className="fl-showcase-note">{t.illustration}</small></div>
 </section>
}

function useLandingMotion(root:RefObject<HTMLDivElement|null>){
 useEffect(()=>{
  const el=root.current;if(!el)return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const hero=el.querySelector<HTMLElement>('.fl-hero');
  const phone=hero?.querySelector<HTMLElement>('.fl-hero-mockup');
  const float=hero?.querySelector<HTMLElement>('.fl-hero-float');
  const income=hero?.querySelector<HTMLElement>('.fl-hero-income');
  let active=true,frame=0,lastProgress=-1;
  const resetPhone=()=>{
    phone?.style.removeProperty('transform');float?.style.removeProperty('translate');income?.style.removeProperty('translate');
    lastProgress=-1;
  };
  const render=()=>{
    frame=0;if(!hero||!active||motion.matches||document.hidden)return;
    const distance=Math.min(360,Math.max(180,window.innerHeight*.43));
    const progress=Math.max(0,Math.min(1,window.scrollY/distance));
    // Avoid rewriting inherited styles after the phone has reached its final pose.
    if(progress===lastProgress)return;lastProgress=progress;
    const rest=1-progress*progress*(3-2*progress);
    if(phone)phone.style.transform=`translate3d(0,${-106*rest}px,0) perspective(1400px) rotateX(${66*rest}deg) rotateZ(${-10*rest}deg)`;
    if(float)float.style.translate=`0 ${-85*rest}px`;
    if(income)income.style.translate=`0 ${-125*rest}px`;
  };
  const schedule=()=>{
    // Once upright, no more animation frames are needed until scrolling back.
    if(active&&!motion.matches&&!document.hidden&&!frame&&(lastProgress!==1||window.scrollY<Math.min(360,Math.max(180,window.innerHeight*.43))))frame=requestAnimationFrame(render);
  };
  const reset=()=>{if(motion.matches){if(frame)cancelAnimationFrame(frame);frame=0;resetPhone()}else{lastProgress=-1;schedule()}};
  const updateVisibility=()=>{el.classList.toggle('fl-page-hidden',document.hidden);if(!document.hidden)schedule()};
  const selector='.fl-hero,.fl-overview,.fl-section-heading,.fl-feature,.fl-story-step,.fl-ribbon,.fl-step-grid article,.fl-security,.fl-final,.fl-motion-showcase,.fl-end-wordmark,.fl-end-grid';
  const elements=Array.from(el.querySelectorAll<HTMLElement>(selector));
  const observer=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{for(const entry of entries){const target=entry.target as HTMLElement;target.classList.toggle('fl-in-view',entry.isIntersecting);if(entry.isIntersecting&&!target.matches('.fl-story-step,.fl-ribbon')){target.classList.add('fl-revealed');}if(target===hero){active=entry.isIntersecting;if(active)schedule();}}},{threshold:0.08}):null;
  if(observer)elements.forEach(node=>observer.observe(node));else elements.forEach(node=>{node.classList.add('fl-in-view');if(!node.matches('.fl-story-step,.fl-ribbon'))node.classList.add('fl-revealed')});
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',reset,{passive:true});
  motion.addEventListener('change',reset);document.addEventListener('visibilitychange',updateVisibility);updateVisibility();
  return()=>{observer?.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',reset);motion.removeEventListener('change',reset);document.removeEventListener('visibilitychange',updateVisibility);if(frame)cancelAnimationFrame(frame);resetPhone()};
 },[root]);
}

export default function Landing(){
 const [lang,setLang]=useState<Language>('id'),[menu,setMenu]=useState(false);
 const root=useRef<HTMLDivElement>(null);useLandingMotion(root);
 useEffect(()=>{
  const params=new URLSearchParams(location.search);
  if(params.get('lang')==='en')setLang('en');
  // Preserve older installed apps whose saved launch URL is still "/".
  const standalone=window.matchMedia('(display-mode: standalone)').matches||!!(navigator as Navigator&{standalone?:boolean}).standalone;
  if(standalone&&params.get('view')!=='website'){location.replace('/app'+location.search+location.hash);return}
  // A service worker from before the migration may still focus the root URL.
  const openNotifications=(event:MessageEvent)=>{if(event.data?.type==='finora-open-notifications')location.assign('/app?notifications=1')};
  navigator.serviceWorker?.addEventListener('message',openNotifications);
  return()=>navigator.serviceWorker?.removeEventListener('message',openNotifications);
 },[]);
 const changeLang=(next:Language)=>{setLang(next);const u=new URL(location.href);if(next==='en')u.searchParams.set('lang','en');else u.searchParams.delete('lang');history.replaceState(null,'',u);setMenu(false)};
 const t=copy[lang],ids=['features','how','faq'];
 return <div ref={root} className="finora-landing" id="top" lang={lang}>
 <header className="fl-header"><div className="fl-container fl-nav"><Logo/><nav className={menu?'fl-nav-links open':'fl-nav-links'} aria-label={lang==='id'?'Navigasi utama':'Main navigation'}>{t.nav.map((n,i)=><a key={n} href={'#'+ids[i]} onClick={()=>setMenu(false)}>{n}</a>)}</nav><div className="fl-nav-actions"><div className="fl-language" aria-label={t.language}><button type="button" aria-pressed={lang==='id'} onClick={()=>changeLang('id')}>ID</button><button type="button" aria-pressed={lang==='en'} onClick={()=>changeLang('en')}>EN</button></div><a className="fl-button fl-nav-cta" href="/app">{t.open}<ArrowUpRight size={15}/></a><button className="fl-menu" type="button" aria-expanded={menu} aria-label={menu?t.close:t.menu} onClick={()=>setMenu(v=>!v)}>{menu?<X size={20}/>:<Menu size={20}/>}</button></div></div></header>
 <main>
 <section className="fl-hero fl-container"><img className="fl-landscape" src="/brand/landing/hills.webp" alt="" width={1600} height={900} fetchPriority="high"/><div className="fl-hero-copy"><div className="fl-eyebrow"><span/> {t.heroLabel}</div><h1>{t.heroTitle[0]} <em>{t.heroTitle[1]}</em></h1><p>{t.heroText}</p><div className="fl-hero-actions"><a className="fl-button" href="/app">{t.heroCta}<ArrowUpRight size={19}/></a><a href="#features" className="fl-text-link">{t.secondary}<ArrowRight size={17}/></a></div></div><div className="fl-hero-product"><div className="fl-hero-mockup"><IPhoneFrame><Dashboard t={t}/></IPhoneFrame></div><div className="fl-hero-float"><div className="fl-float-icon"><ShieldCheck size={22}/></div><div><span>{t.safe}</span><strong>Rp3.250.000</strong><small>{t.example}</small></div><span className="fl-float-up"><TrendingUp size={20}/></span></div><div className="fl-hero-income"><span><ArrowDownLeft size={20}/></span><div><small>{t.income}</small><strong>+Rp5.700.000</strong><small>{t.example}</small></div></div></div><p className="fl-hero-disclaimer">{t.illustration}</p></section>
 <div className="fl-container fl-ribbon">
   {[0,1].map(i=><div key={i} className="fl-run" aria-hidden={i===1}><span><Wallet size={20}/>{t.accounts}</span><span><ScanLine size={20}/>{t.receipt}</span><span><Target size={20}/>{t.saving}</span><span><ChartNoAxesCombined size={20}/>{t.cashflow}</span></div>)}
 </div>
 <section className="fl-container fl-overview">
   <div className="fl-overview-copy">
     <span>● {t.dashboardLabel}</span>
     <h2>{t.dashboardTitle}</h2>
     <p>{lang==='id'?'Cek saldo semua rekening, catat transaksi dari struk, dan pantau arus kas bulanan di Finora.':'Check account balances, log receipts and track monthly cash flow in Finora.'}</p>
     <div className="fl-highlights">{[t.balance,t.income,t.expense].map(item=><strong key={item}>{item}</strong>)}</div>
     <a href="/app">{t.open}<ArrowRight size={20}/></a>
   </div>
   <div className="fl-hand" role="img" aria-label={lang==='id'?'Beranda Finora di iPhone':'Finora dashboard on iPhone'}/>
 </section>
 <FeatureStory t={t} lang={lang}/>
 <ProductShowcase t={t} lang={lang}/>
 <section className="fl-container fl-section fl-steps" id="how"><div className="fl-section-heading"><h2>{t.stepsTitle}</h2></div><div className="fl-step-grid">{t.steps.map(([title,detail],i)=><article key={title}><div className="fl-step-art"><Clay index={[11,6,3][i]}/></div><h3>{title}</h3><p>{detail}</p></article>)}</div></section>
 <section id="privacy" className="fl-container fl-security"><div className="fl-security-icon"><ShieldCheck size={48}/></div><div><h2>{t.secureTitle}</h2><p>{t.secureText}</p><ul>{t.securePoints.map(p=><li key={p}><Check size={18}/>{p}</li>)}</ul></div></section>
 <section className="fl-container fl-section fl-faq" id="faq"><div className="fl-section-heading"><h2>{t.faqTitle}</h2></div><div>{t.faq.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={20}/></summary><p>{a}</p></details>)}</div></section>
 <section className="fl-container fl-final"><div className="fl-final-inner"><img className="fl-final-landscape" src="/brand/landing/hills.webp" alt="" width={1600} height={900} loading="lazy" decoding="async"/><div><h2>{t.ctaTitle}</h2><p>{t.ctaText}</p></div><a className="fl-button fl-button-dark" href="/app">{t.open}<ArrowUpRight size={18}/></a></div></section>
 </main>
 <footer className="fl-end-footer"><div className="fl-container fl-end-content"><div className="fl-end-grid"><div className="fl-end-brand"><Logo/><p>{lang==='id'?'Satu tempat untuk mencatat, memahami, dan merencanakan keuangan pribadi.':'One place to record, understand, and plan your personal finances.'}</p><a className="fl-end-open" href="/app">{t.open}<ArrowUpRight size={15}/></a></div><nav className="fl-end-column" aria-label={lang==='id'?'Pencatatan':'Recording'}><h3>{lang==='id'?'Pencatatan':'Recording'}</h3><a href="#feature-accounts">{t.accounts}</a><a href="#feature-capture">{t.receipt}</a><a href="#feature-capture">{t.voice}</a><a href="#feature-cashflow">{t.cashflow}</a></nav><nav className="fl-end-column" aria-label={lang==='id'?'Perencanaan':'Planning'}><h3>{lang==='id'?'Perencanaan':'Planning'}</h3><a href="#feature-goals">{t.saving}</a><a href="#feature-goals">{lang==='id'?'Anggaran & wishlist':'Budgets & wishlist'}</a><a href="#feature-insight">Smart Insight</a><a href="#features">{lang==='id'?'Semua fitur':'All features'}</a></nav><nav className="fl-end-column" aria-label={lang==='id'?'Tentang Finora':'About Finora'}><h3>{lang==='id'?'Tentang Finora':'About Finora'}</h3><a href="#how">{t.nav[1]}</a><a href="#faq">FAQ</a><a href="#privacy">{lang==='id'?'Privasi & keamanan':'Privacy & security'}</a><a href="#top">{lang==='id'?'Kembali ke atas':'Back to top'}</a></nav></div><div className="fl-end-bottom"><small>© 2026 Finora. {lang==='id'?'Hak cipta dilindungi.':'All rights reserved.'}</small><div className="fl-end-legal"><a href="#privacy">{lang==='id'?'Privasi & keamanan':'Privacy & security'}</a><a href="#faq">{lang==='id'?'Bantuan':'Help'}</a></div><div className="fl-end-language"><span>{t.language}</span><div className="fl-language" aria-label={lang==='id'?'Bahasa footer':'Footer language'}><button type="button" aria-pressed={lang==='id'} onClick={()=>changeLang('id')}>ID</button><button type="button" aria-pressed={lang==='en'} onClick={()=>changeLang('en')}>EN</button></div></div></div><p className="fl-end-disclaimer">{t.footer}</p></div><div className="fl-end-wordmark" aria-hidden="true">finora<span>.</span></div></footer>
 </div>
}


