// Local browser smoke using synthetic API responses only; never hits production.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
import {mkdir} from 'node:fs/promises';
const base='http://127.0.0.1:3100';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3100'],{stdio:'inherit',env:{...process.env,DATABASE_URL:''}});
let browser;
const empty={accounts:[],tx:[],goals:[],budgets:[],debts:[],assets:[],events:[],wish:[]};
const fixture={...empty,accounts:[{id:'a',name:'Rekening bank dengan nama panjang',type:'Bank',initial:9876543210123,color:'#fff'},{id:'b',name:'Dompet digital',type:'E-wallet',initial:250000,color:'#fff'}]};
const user={id:'ui-test',email:'qa@example.invalid',displayName:'QA Finora'};
async function ready(){for(let i=0;i<60;i++){try{if((await fetch(base+'/app')).ok)return}catch{}await new Promise(r=>setTimeout(r,500))}throw Error('Local Next server failed to start')}
async function contextFor(width,height,data,theme='classic',dark=false,accountUser=user){
 const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',isMobile:width<=760,hasTouch:width<=900,deviceScaleFactor:1});
 await context.addInitScript(({theme,dark})=>{localStorage.setItem('finora-onboarded-v1','1');localStorage.setItem('finora-theme-v1',theme);localStorage.setItem('finora-dark',String(dark))},{theme,dark});
 await context.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  const replies={'/api/auth':{configured:true,user:accountUser,emailOtpReady:true},'/api/workspace':{data,revision:1},'/api/family':{family:null,members:[],goals:[],entries:[]},'/api/account':{...accountUser,createdAt:'2026-12-01T00:00:00Z',activeSessions:1,emailVerified:true,needsPassword:false},'/api/auth-methods':{passkey:false,google:false,github:false,passkeys:[],identities:[]},'/api/notifications':{userId:accountUser.id,configured:true,enabled:false,preferences:{},items:[],devices:0},'/api/ai':{configured:false}};
  await route.fulfill({json:replies[path]||{ok:true}});
 });
 const page=await context.newPage();
 await page.goto(base+'/app');await page.locator('.app .content').waitFor({timeout:30000});
 return {context,page};
}
async function noOverflow(page,label){
 const dimensions=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
 assert(dimensions.scroll<=dimensions.w+2,`${label}: page horizontal overflow ${JSON.stringify(dimensions)}`);
}
async function nav(page,width,label){
 await page.locator(width<=760?'.bottom-nav':'.sidebar').getByRole('button',{name:label,exact:true}).click();
}
async function screenshot(page,name){await page.screenshot({path:'ui-p2-results/'+name+'.png',animations:'disabled'})}
try{
 await ready();browser=await chromium.launch({headless:true});await mkdir('ui-p2-results',{recursive:true});
 // The public landing ribbon must move left on mobile and desktop, but stay
 // paused offscreen and offer a static, scrollable list for reduced motion.
 for(const [width,height] of [[390,844],[1366,900]]){
  const landingContext=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'no-preference',isMobile:width<=760,hasTouch:width<=760,deviceScaleFactor:1});
  const landing=await landingContext.newPage();
  await landing.goto(base+'/',{waitUntil:'domcontentloaded'});
  const ribbon=landing.locator('.fl-ribbon');
  await ribbon.scrollIntoViewIfNeeded();
  await landing.waitForFunction(()=>{const run=document.querySelector('.fl-ribbon .fl-run');return run&&getComputedStyle(run).animationPlayState==='running'&&getComputedStyle(run).animationName==='fl-travel'},null,{timeout:10000});
  const before=await ribbon.locator('.fl-run').first().evaluate(el=>new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);
  await landing.waitForFunction(x=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.fl-ribbon .fl-run')).transform).m41<x-1,before,{timeout:5000});
  const copies=await ribbon.locator('.fl-run').evaluateAll(nodes=>nodes.map(el=>({width:el.getBoundingClientRect().width,display:getComputedStyle(el).display})));
  assert(copies.length===2&&copies.every(x=>x.display!=='none')&&Math.abs(copies[0].width-copies[1].width)<1,'Two equally wide ribbons must remain visible for a seamless loop');
  await landing.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  await landing.waitForFunction(()=>getComputedStyle(document.querySelector('.fl-ribbon .fl-run')).animationPlayState==='paused',null,{timeout:10000});
  await landing.emulateMedia({reducedMotion:'reduce'});
  const staticRibbon=await ribbon.evaluate(el=>({overflow:getComputedStyle(el).overflowX,animation:getComputedStyle(el.querySelector('.fl-run')).animationName,duplicate:getComputedStyle(el.querySelector('.fl-run[aria-hidden=true]')).display}));
  assert.deepEqual(staticRibbon,{overflow:'auto',animation:'none',duplicate:'none'});
  await landingContext.close();console.log('Landing ribbon animation, visibility pause, reduced motion:',width,'PASS');
 }
 for(const [width,height] of [[390,844],[768,1024],[1024,768],[1440,900]]){
  const {context,page}=await contextFor(width,height,fixture,width===768?'liquid-glass':'classic',width===1024);
  if(width===390){
   const videoRequests=[];page.on('request',req=>{if(req.url().includes('/motion/finora-splash-white-v1.mp4'))videoRequests.push(req.url())});
   await page.emulateMedia({reducedMotion:'no-preference'});await page.reload();await page.locator('.app .content').waitFor({timeout:30000});
   assert.ok(videoRequests.length>0,'Fresh app mount with motion enabled requests splash video');
   videoRequests.length=0;
   await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await page.locator('.app .content').waitFor({timeout:30000});assert.deepEqual(videoRequests,[],'Reduced-motion mount skips splash video');console.log('Splash replay and reduced motion PASS');
  }
  assert.equal(await page.getByRole('group',{name:'Mode keuangan'}).count(),0);await noOverflow(page,width+' home');await screenshot(page,width+'-home');
  await nav(page,width,'Rekening');await page.locator('.wallet-card').first().waitFor();
  assert.equal(await page.getByRole('group',{name:'Mode keuangan'}).count(),0);await noOverflow(page,width+' accounts');
  const amounts=await page.locator('.wallet-card h2').evaluateAll(nodes=>nodes.map(n=>({client:n.clientWidth,scroll:n.scrollWidth})));
  assert(amounts.every(x=>x.scroll<=x.client+2),width+' account balance overflow '+JSON.stringify(amounts));
  await screenshot(page,width+'-accounts');
  const open=page.getByRole('button',{name:'Rekening baru',exact:true});await open.click();
  const dialog=page.getByRole('dialog',{name:'Tambah rekening'});await dialog.waitFor();
  assert(await dialog.evaluate(el=>el.matches(':modal')));
  await page.keyboard.press('Tab');assert(await dialog.evaluate(el=>el.contains(document.activeElement)));
  await screenshot(page,width+'-dialog');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert(await open.evaluate(el=>document.activeElement===el),'Focus should return to the opener');
  await nav(page,width,width<=760?'Scan':'Scan struk');await page.getByText('Scan dokumen',{exact:true}).waitFor();
  assert.equal(await page.getByRole('group',{name:'Mode keuangan'}).count(),0);await noOverflow(page,width+' scanner');await screenshot(page,width+'-scan');
  await nav(page,width,'Transaksi');await page.getByRole('heading',{name:'Belum ada transaksi'}).waitFor();
  await noOverflow(page,width+' transactions');
  await page.getByRole('textbox',{name:'Cari transaksi'}).fill('test');
  await page.getByRole('button',{name:'Reset filter'}).click();
  assert.equal(await page.getByRole('textbox',{name:'Cari transaksi'}).inputValue(),'');
  await nav(page,width,'Akun');await page.getByRole('button',{name:/Nama profil/}).click();
  const accountDialog=page.getByRole('dialog',{name:'Edit nama profil'});await accountDialog.waitFor();
  await page.keyboard.press('Escape');await accountDialog.waitFor({state:'detached'});
  await noOverflow(page,width+' account');await screenshot(page,width+'-account');
  await context.close();console.log('P2 responsive and keyboard smoke:',width,'PASS');
 }
 const {context,page}=await contextFor(390,844,empty);
 await nav(page,390,'Rekening');await page.getByRole('heading',{name:'Belum ada rekening'}).waitFor();
 await page.getByRole('button',{name:'Tambah rekening',exact:true}).click();
 await page.getByRole('dialog',{name:'Tambah rekening'}).waitFor();await page.keyboard.press('Escape');
 await nav(page,390,'Beranda');
 for(const [name,title] of [['Tabungan','Belum ada target tabungan'],['Anggaran','Belum ada anggaran'],['Utang & piutang','Belum ada utang atau piutang'],['Aset & kekayaan','Belum ada aset'],['Wishlist','Wishlist masih kosong']]){
  await page.locator('.quick-actions').getByRole('button',{name,exact:true}).click();
  await page.getByRole('heading',{name:title,exact:true}).waitFor();
  await noOverflow(page,name+' empty');await nav(page,390,'Beranda');
 }
 await context.close();console.log('P2 empty-state navigation PASS');
 // New-account balances and real income use the same total on both screens.
 for(const [theme,dark] of [['classic',false],['liquid-glass',true]]){
  const {context,page}=await contextFor(390,844,empty,theme,dark);
  let stored=structuredClone(empty),revision=1;
  await page.route('**/api/workspace',async route=>{
   if(route.request().method()==='PUT'){
    const payload=route.request().postDataJSON();
    assert.equal(payload.revision,revision);
    stored=payload.data;revision++;
    await route.fulfill({json:{revision,notificationCount:0}});
   }else await route.fulfill({json:{data:stored,revision}});
  });
  const save=async dialog=>{
   const pending=page.waitForRequest(r=>r.method()==='PUT'&&new URL(r.url()).pathname==='/api/workspace');
   await dialog.getByRole('button',{name:'Simpan',exact:true}).click();
   await pending;await dialog.waitFor({state:'detached'});
   const notice=page.locator('.finora-release-notice');
   await notice.waitFor({timeout:10000});
   await notice.getByRole('button',{name:'Tutup pemberitahuan'}).click();
  };
  const create=async(name,amount,type)=>{
   await page.getByRole('button',{name:'Rekening baru',exact:true}).click();
   const dialog=page.getByRole('dialog',{name:'Tambah rekening'});
   await dialog.getByLabel('Nama',{exact:true}).fill(name);
   await dialog.getByLabel('Jenis rekening',{exact:true}).selectOption(type);
   await dialog.getByLabel('Saldo rekening saat ini (Rp)',{exact:true}).fill(String(amount));
   assert.equal(await dialog.locator('select').count(),1,'No confusing second funding-mode select');
   await save(dialog);
  };
  await nav(page,390,'Rekening');
  await create('Bank QA',500000,'Bank');
  assert.equal(stored.accounts[0].initial,500000);assert.equal(stored.tx.length,0);
  assert.equal(await page.locator('.account-total-amount').innerText(),'Rp500.000');
  assert.equal(await page.locator('.wallet-card h2').innerText(),'Rp500.000');
  assert.equal(await page.getByText('Saldo sebelum transaksi',{exact:false}).count(),0);
  await nav(page,390,'Beranda');
  assert.equal(await page.locator('.home-balance-value').innerText(),'Rp500.000');
  assert.equal(await page.locator('.home-flow-metric.income strong').innerText(),'Rp0');
  await nav(page,390,'Rekening');
  await page.getByRole('button',{name:'Tambah uang ke Bank QA',exact:true}).click();
  let dialog=page.getByRole('dialog',{name:'Tambah transaksi'});
  assert.equal(await dialog.getByRole('button',{name:'Pemasukan',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await dialog.getByLabel('Rekening',{exact:true}).inputValue(),stored.accounts[0].id);
  await dialog.getByLabel('Nominal (Rp)',{exact:true}).fill('100000');
  await save(dialog);
  assert.equal(stored.tx.length,1);assert.equal(stored.tx[0].amount,100000);
  assert.equal(stored.accounts[0].initial,500000);
  assert.equal(await page.locator('.account-total-amount').innerText(),'Rp600.000');
  await page.getByRole('button',{name:'Edit Bank QA',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'Edit rekening'});
  assert.equal(await dialog.locator('.account-current-balance strong').innerText(),'Rp600.000');
  assert.equal(await dialog.getByLabel('Saldo awal (Rp)',{exact:true}).isVisible(),false);
  await dialog.getByLabel('Nama',{exact:true}).fill('Bank QA baru');
  await save(dialog);
  assert.equal(stored.accounts[0].initial,500000);assert.equal(stored.tx.length,1);
  await create('Cash QA',0,'Cash');
  await nav(page,390,'Scan');
  await page.locator('.manual-actions').getByRole('button',{name:'Transfer',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'Tambah transaksi'});
  await dialog.getByLabel('Nama',{exact:true}).fill('Pindah tunai QA');
  await dialog.getByLabel('Nominal (Rp)',{exact:true}).fill('75000');
  await dialog.getByLabel('Rekening tujuan',{exact:true}).selectOption(stored.accounts[1].id);
  await save(dialog);
  assert.equal(stored.tx.length,2);assert.equal(stored.tx[1].type,'transfer');
  await nav(page,390,'Rekening');
  assert.equal(await page.locator('.account-total-amount').innerText(),'Rp600.000');
  await page.getByRole('button',{name:'Buka semua',exact:true}).click();
  const balances=page.locator('.wallet-card h2');
  assert.deepEqual(await balances.allTextContents(),['Rp525.000','Rp75.000']);
  // Expanded wallet cards may defer offscreen rendering; scroll each into view
  // and verify the painted text as well as the underlying balance.
  for(const [index,amount] of ['Rp525.000','Rp75.000'].entries()){
   await balances.nth(index).scrollIntoViewIfNeeded();
   await page.waitForFunction(({index,amount})=>document.querySelectorAll('.wallet-card h2')[index]?.innerText===amount,{index,amount},{timeout:10000});
  }
  await noOverflow(page,theme+' new balance');
  await page.reload();await page.locator('.home-balance-value').waitFor({timeout:30000});
  assert.equal(await page.locator('.home-balance-value').innerText(),'Rp600.000');
  assert.equal(await page.locator('.home-flow-metric.income strong').innerText(),'Rp100.000');
  await context.close();console.log('Unified balance, real top-up, edit, transfer, and reload:',theme,'PASS');
 }
 // Isolated voice batch and AI Vision UI: no production data or AI requests.
 {
  const data={...empty,accounts:[{id:'bri',name:'Bank BRI',type:'Bank',initial:500000,color:'#fff'}]};
  const {context,page}=await contextFor(390,844,data);
  await page.route('**/api/workspace',async route=>{if(route.request().method()!=='PUT')return route.fallback();await route.fulfill({json:{revision:2,notificationCount:0}})});
  await nav(page,390,'Scan');
  await page.locator('.voice-input textarea').fill('beli kopi 32.500, roti roma 14.000, sprit 14.000 dari bank BRI');
  assert.equal(await page.locator('.voice-summary').count(),4);
  const pending=page.waitForRequest(r=>r.method()==='PUT'&&new URL(r.url()).pathname==='/api/workspace');
  await page.getByRole('button',{name:'Catat 3 transaksi'}).click();
  const tx=(await pending).postDataJSON().data.tx;
  assert.equal(tx.length,3);assert.deepEqual(tx.map(t=>t.amount),[32500,14000,14000]);assert.ok(tx.every(t=>t.account==='bri'));
  await context.close();console.log('Voice batch records all three items in one save PASS');
 }
 {
  const {context,page}=await contextFor(390,844,{...empty,accounts:[{id:'bri',name:'Bank BRI',type:'Bank',initial:500000,color:'#fff'}]});
  let payload;let writes=0;
  await page.route('**/api/receipt-ai',async route=>{
   payload=route.request().postDataJSON();
   await route.fulfill({json:{text:'KAFE TEST\nTanggal: 01/01/2025 19:32\nKOPI\n1x Rp 15.000,00 Rp 15.000,00\nROTI\n1x Rp 10.000,00 Rp 10.000,00\nTotal Items 2\nTotal Rp 25.000,00\nQRIS'}});
  });
  await page.route('**/api/workspace',async route=>{if(route.request().method()!=='PUT')return route.fallback();writes++;await route.fulfill({json:{revision:2,notificationCount:0}})});
  await nav(page,390,'Scan');
  const scanner=page.locator('.scanner-card');
  const aiButton=scanner.getByRole('button',{name:'Scan AI Vision',exact:true});
  assert.equal(await scanner.locator('input[type=checkbox]').count(),0);
  assert.equal(await aiButton.getAttribute('aria-pressed'),'false');
  await aiButton.click();assert.equal(await aiButton.getAttribute('aria-pressed'),'true');
  await aiButton.click();assert.equal(await aiButton.getAttribute('aria-pressed'),'false');
  await aiButton.click();assert.equal(await aiButton.getAttribute('aria-pressed'),'true');
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=320;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,320,320);ctx.fillStyle='black';ctx.fillText('QA receipt',20,30);return c.toDataURL('image/png').split(',')[1]});
  await scanner.locator('input[type=file]').last().setInputFiles({name:'dummy.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await scanner.getByText('Hasil pembacaan AI',{exact:true}).waitFor({timeout:20000});
  assert.equal(payload.consent,true);assert.ok(payload.image.startsWith('data:image/jpeg;base64,'));
  const amountInput=scanner.getByLabel('Koreksi nominal total (Rp)',{exact:true});
  assert.equal(await amountInput.inputValue(),'25.000');
  await amountInput.fill('');
  assert.equal(await amountInput.inputValue(),'');
  assert.ok(await scanner.getByText('Perlu diisi',{exact:true}).isVisible());
  assert.equal(await scanner.getByRole('button',{name:'Data sudah benar · Catat transaksi'}).count(),0);
  await amountInput.fill('26.000');
  assert.ok(await scanner.getByText('Rp26.000',{exact:true}).isVisible());
  assert.equal(writes,0);await scanner.locator('select').selectOption('bri');assert.equal(writes,0);
  const pending=page.waitForRequest(r=>r.method()==='PUT'&&new URL(r.url()).pathname==='/api/workspace');
  await scanner.getByRole('button',{name:'Data sudah benar · Catat transaksi'}).click();
  const tx=(await pending).postDataJSON().data.tx;assert.equal(tx.length,1);assert.equal(tx[0].amount,26000);assert.equal(tx[0].account,'bri');
  await context.close();console.log('AI receipt requires explicit confirmation and posts one correct transaction PASS');
 }
 // Confirmed transaction feedback: actual React UI and mocked PUT, no production data.
 for(const [width,height,theme,dark,kind,title] of [
  [390,844,'classic',false,'Pengeluaran','Pengeluaran berhasil dicatat'],
  [320,568,'liquid-glass',true,'Pemasukan','Pemasukan berhasil dicatat'],
 ]){
  const {context,page}=await contextFor(width,height,fixture,theme,dark);
  let acknowledge;const gate=new Promise(resolve=>{acknowledge=resolve});
  await page.route('**/api/workspace',async route=>{
   if(route.request().method()!=='PUT')return route.fallback();
   await gate;await route.fulfill({json:{revision:2,notificationCount:0}});
  });
  await nav(page,width,'Scan');
  await page.locator('.manual-actions').getByRole('button',{name:kind,exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Tambah transaksi'});await dialog.waitFor();
  await dialog.getByLabel('Nama',{exact:true}).fill('QA notifikasi dummy');
  await dialog.getByLabel('Nominal (Rp)',{exact:true}).fill('25000');
  const pending=page.waitForRequest(req=>req.method()==='PUT'&&new URL(req.url()).pathname==='/api/workspace');
  await dialog.getByRole('button',{name:'Simpan',exact:true}).click();
  const request=await pending;
  assert.equal(request.postDataJSON().data.tx[0].name,'QA notifikasi dummy');
  assert.equal(await page.locator('.finora-release-notice').count(),0,'No success before acknowledgement');
  acknowledge();
  const notice=page.locator('.finora-release-notice');await notice.waitFor({timeout:10000});
  assert((await notice.innerText()).includes(title));
  assert((await notice.innerText()).includes('Rp25.000'));
  const geometry=await notice.evaluate(el=>{
   const r=el.getBoundingClientRect(),layer=el.parentElement;
   return {w:r.width,x:r.x,y:r.y,h:r.height,viewportW:innerWidth,viewportH:innerHeight,blur:getComputedStyle(layer,'::before').backdropFilter,overlayPointer:getComputedStyle(layer).pointerEvents,cardPointer:getComputedStyle(el).pointerEvents};
  });
  assert(Math.abs(geometry.x+geometry.w/2-geometry.viewportW/2)<3,JSON.stringify(geometry));
  assert(geometry.w<=248&&geometry.x>=0&&geometry.y>=0&&geometry.y+geometry.h<=geometry.viewportH,JSON.stringify(geometry));
  assert(geometry.y+geometry.h/2<geometry.viewportH/2,JSON.stringify(geometry));
  assert(geometry.blur.includes('blur(5px)'),JSON.stringify(geometry));
  assert.equal(geometry.overlayPointer,'none');assert.equal(geometry.cardPointer,'auto');
  await screenshot(page,theme+'-confirmation');
  if(theme==='classic')await notice.waitFor({state:'detached',timeout:6500});
  else{await notice.getByRole('button',{name:'Tutup pemberitahuan'}).click();await notice.waitFor({state:'detached'});}
  await context.close();console.log('Transaction confirmation after server ACK, '+theme+' PASS');
 }
 // Same full workspace for owner + member, isolated from private data.
 const wife={id:'wife-ui-test',email:'wife@example.invalid',displayName:'Istri QA'};
 const privateA={...empty,accounts:[{id:'private-a',name:'Rekening pribadi ayah',type:'Bank',initial:1000000,color:'#fff'}],tx:[{id:'history-a',name:'Belanja lama QA',detail:'Rincian lama QA',type:'expense',amount:100000,account:'private-a',category:'Belanja',date:'2026-12-30'}]};
 const privateB={...empty,accounts:[{id:'private-b',name:'Rekening pribadi istri',type:'Bank',initial:700000,color:'#fff'}]};
 const a=await contextFor(1366,900,privateA),b=await contextFor(390,844,privateB,'liquid-glass',false,wife);
 const familyId='11111111-1111-4111-8111-111111111111',code='AAAAAA-BBBBBB-CCCCCC-DDDDDD';
 let members=[],shared=structuredClone(empty),rev=0,privateWrites=0;
 const pages=[[a.page,1366,user,privateA],[b.page,390,wife,privateB]];
 for(const [p,w,u,personal] of pages){
  await p.route('**/api/workspace',async route=>{if(route.request().method()==='PUT')privateWrites++;await route.fulfill({json:{data:personal,revision:1}})});
  await p.route('**/api/family',async route=>{
   let extra={};if(route.request().method()==='POST'){const x=route.request().postDataJSON();if(x.action==='create'&&u.id===user.id){members.push(user);if(x.confirmImport){shared=structuredClone(privateA);rev=1}extra={code}}if(x.action==='join'&&x.code===code)members.push(wife);if(x.action==='import-personal'&&u.id===user.id&&x.confirmImport&&rev===0){shared=structuredClone(privateA);rev=1}if(x.action==='remove')members=members.filter(m=>m.id!==x.memberId)}
   const family=members.some(m=>m.id===u.id)?{id:familyId,name:'Keluarga QA',owner:u.id===user.id,inviteExpiresAt:'2030-01-01'}:null;
   await route.fulfill({json:{family,members:family?members.map(m=>({id:m.id,name:m.displayName,owner:m.id===user.id,contribution:0})):[],entries:[],goals:[],canImportPersonal:!!family?.owner&&rev===0,...extra}});
  });
  await p.route('**/api/family-workspace*',async route=>{
   if(!members.some(m=>m.id===u.id))return route.fulfill({status:403,json:{error:'Belum bergabung'}});
   if(route.request().method()==='PUT'){const x=route.request().postDataJSON();assert.equal(new URL(route.request().url()).searchParams.get('familyId'),familyId);if(x.revision!==rev)return route.fulfill({status:409,json:{error:'Konflik'}});shared=x.data;rev++;return route.fulfill({json:{revision:rev,notificationCount:0}})}
   await route.fulfill({json:{data:shared,revision:rev,family:{id:familyId,name:'Keluarga QA',owner:u.id===user.id}}});
  });
  await p.route('**/api/family-notifications*',route=>route.fulfill({json:{items:[]}}));
 }
 const mode=async(p,name)=>{const w=pages.find(([page])=>page===p)[1];if(!await p.getByRole('group',{name:'Mode keuangan'}).count())await nav(p,w,'Akun');const group=p.getByRole('group',{name:'Mode keuangan'});await group.waitFor();assert.equal(await group.getByRole('button').count(),2);const btn=group.getByRole('button',{name,exact:true});await btn.click();await p.getByRole('heading',{name:name==='Keluarga'?'Keuangan keluarga':'Keuangan saya',exact:true}).waitFor();assert.equal(await group.count(),0,'Mode buttons are restricted to Akun');};
 const saveFamily=async(p,dialog)=>{const ack=p.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname==='/api/family-workspace'&&r.status()===200);await dialog.getByRole('button',{name:'Simpan',exact:true}).click();await ack;await dialog.waitFor({state:'detached'});const notice=p.locator('.finora-release-notice');await notice.waitFor({timeout:10000});await notice.getByRole('button',{name:'Tutup pemberitahuan'}).click()};
 await nav(a.page,1366,'Akun');await a.page.getByRole('button',{name:'Buat keluarga',exact:true}).click();
 let d=a.page.getByRole('dialog',{name:'Buat keluarga'});await d.getByLabel('Nama keluarga').fill('Keluarga QA');await d.getByLabel('Saya setuju menyalin semua data pribadi ke keluarga').check();await d.getByLabel('Saya setuju menyalin semua data pribadi ke keluarga').uncheck();await d.getByRole('button',{name:'Buat keluarga',exact:true}).click();
 await a.page.getByLabel('Kode keluarga',{exact:true}).waitFor();assert.equal(await a.page.getByLabel('Kode keluarga',{exact:true}).inputValue(),code);
 await nav(b.page,390,'Akun');await b.page.getByRole('button',{name:'Gabung keluarga',exact:true}).click();d=b.page.getByRole('dialog',{name:'Gabung keluarga'});await d.getByLabel('Kode keluarga').fill(code);await d.getByRole('button',{name:'Gabung keluarga',exact:true}).click();await d.waitFor({state:'detached'});
 // Existing empty family can be seeded by the owner after a member has joined.
 await mode(b.page,'Keluarga');assert.equal(await b.page.locator('.home-balance-value').innerText(),'Rp0');
 await a.page.getByRole('button',{name:'Salin data pribadi',exact:true}).click();
 d=a.page.getByRole('dialog',{name:'Salin data pribadi'});assert.equal(await d.getByRole('button',{name:'Salin data pribadi',exact:true}).isEnabled(),false);
 await d.getByLabel('Saya setuju menyalin semua data pribadi ke keluarga').check();await d.getByRole('button',{name:'Salin data pribadi',exact:true}).click();await d.waitFor({state:'detached'});
 assert.equal(await a.page.getByRole('button',{name:'Salin data pribadi',exact:true}).count(),0);
 await b.page.bringToFront();await b.page.waitForFunction(()=>document.querySelector('.home-balance-value')?.textContent==='Rp900.000',null,{timeout:15000});
 await mode(a.page,'Keluarga');
 for(const [p] of pages){assert.equal(await p.locator('.home-balance-value').innerText(),'Rp900.000');await p.reload();await p.getByRole('heading',{name:'Keuangan keluarga',exact:true}).waitFor();assert.equal(await p.locator('.home-balance-value').innerText(),'Rp900.000')}
 assert.equal(shared.tx[0].detail,'Rincian lama QA');
 for(const [p,w] of pages){await p.getByRole('heading',{name:'Keuangan keluarga',exact:true}).waitFor();await noOverflow(p,'Family mode '+w);await nav(p,w,'Akun');const group=p.getByRole('group',{name:'Mode keuangan'});await group.waitFor();assert.equal(await group.getByRole('button',{name:'Keluarga',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await group.getByRole('button',{name:'Pribadi',exact:true}).getAttribute('aria-pressed'),'false');await noOverflow(p,'Mode account card '+w);await screenshot(p,'family-account-mode-'+w);await nav(p,w,w<=760?'Beranda':'Ringkasan');assert.equal(await group.count(),0)}
 await nav(a.page,1366,'Rekening');await a.page.getByRole('button',{name:'Rekening baru',exact:true}).click();d=a.page.getByRole('dialog',{name:'Tambah rekening'});await d.getByLabel('Nama',{exact:true}).fill('Bank bersama QA');await d.getByLabel('Saldo rekening saat ini (Rp)',{exact:true}).fill('1000000');await saveFamily(a.page,d);
 // No reload: member's home receives new account total through background sync.
 await b.page.bringToFront();await b.page.waitForFunction(()=>document.querySelector('.home-balance-value')?.textContent==='Rp1.900.000',null,{timeout:15000});
 await nav(b.page,390,'Scan');await b.page.locator('.manual-actions').getByRole('button',{name:'Pengeluaran',exact:true}).click();d=b.page.getByRole('dialog',{name:'Tambah transaksi'});await d.getByLabel('Nama',{exact:true}).fill('Belanja dapur QA');await d.getByLabel('Nominal (Rp)',{exact:true}).fill('150000');await saveFamily(b.page,d);
 await a.page.bringToFront();await a.page.waitForFunction(()=>document.querySelector('.account-total-amount')?.textContent==='Rp1.750.000',null,{timeout:15000});
 await nav(b.page,390,'Beranda');assert.equal(await b.page.locator('.home-balance-value').innerText(),'Rp1.750.000');
 await b.page.locator('.quick-actions').getByRole('button',{name:'Tabungan',exact:true}).click();await b.page.getByRole('button',{name:'Tambah',exact:true}).waitFor();
 await nav(a.page,1366,'Tabungan');await a.page.getByRole('button',{name:'Tambah',exact:true}).waitFor();
 // Private data remains untouched on both devices.
 await mode(a.page,'Pribadi');await mode(b.page,'Pribadi');assert.equal(await a.page.locator('.home-balance-value').innerText(),'Rp900.000');assert.equal(await b.page.locator('.home-balance-value').innerText(),'Rp700.000');assert.equal(privateWrites,0);await b.page.reload();await b.page.getByRole('heading',{name:'Keuangan saya',exact:true}).waitFor();assert.equal(await b.page.locator('.home-balance-value').innerText(),'Rp700.000');
 await mode(b.page,'Keluarga');await b.page.waitForFunction(()=>document.querySelector('.home-balance-value')?.textContent==='Rp1.750.000');
 // Revocation clears the family view and restores the private workspace.
 members=members.filter(m=>m.id!==wife.id);await b.page.bringToFront();await b.page.getByRole('heading',{name:'Keuangan saya',exact:true}).waitFor({timeout:15000});assert.equal(await b.page.locator('.home-balance-value').innerText(),'Rp700.000');await b.page.reload();await b.page.getByRole('heading',{name:'Keuangan saya',exact:true}).waitFor();
 await a.context.close();await b.context.close();console.log('Family shared workspace — two independent users, automatic sync, isolated personal balances, revoked access PASS');
 // Actual Chromium service-worker integration, isolated from accounts.
 const pwaContext=await browser.newContext({serviceWorkers:'allow',reducedMotion:'reduce'});
 const pwa=await pwaContext.newPage();
 await pwa.goto(base+'/offline.html');
 await pwa.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready});
 await pwa.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const html=await (await pwa.request.get(base+'/app')).text();
 const chunk=html.match(/src="(\/_next\/static\/chunks\/[^"]+[a-f0-9]{8,}[^"]*\.js)"/i)?.[1];
 assert(chunk,'Expected a hashed Next.js chunk');
 assert.equal(await pwa.evaluate(async path=>(await fetch(path)).status,chunk),200);
 await pwa.waitForFunction(async path=>!!(await (await caches.open('finora-static-v1')).match(path)),chunk);
 await pwa.evaluate(()=>fetch('/api/auth',{cache:'no-store'}));
 const keys=await pwa.evaluate(async()=>Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname))));
 assert(!keys.flat().some(path=>path.startsWith('/api/')||path==='/app'),'Private responses must not be cached');
 // Disconnect the real local origin; browser offline emulation may not reach the worker.
 const stopped=once(server,'exit');server.kill('SIGTERM');await stopped;await pwa.goto(base+'/app');
 await pwa.getByRole('heading',{name:'Koneksi terputus'}).waitFor();
 await pwaContext.close();console.log('P3 Chromium service-worker cache and offline fallback PASS');
}finally{await browser?.close();server.kill('SIGTERM')}


