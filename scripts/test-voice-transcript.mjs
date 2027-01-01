import assert from 'node:assert/strict';
import {mergeSpeech,readSpeechResults} from '../lib/voice-transcript.ts';
const item=(transcript,isFinal=true,confidence=.95)=>({0:{transcript,confidence},isFinal});
const texts=['beli','beli','beli air','beli air galon','beli air galon','beli air galon Rp10.000','beli air galon Rp10.000','beli air galon Rp10.000 dari','beli air galon Rp10.000 dari','beli air galon Rp10.000 dari BRI'];
const expected='beli air galon Rp10.000 dari BRI';
assert.equal(readSpeechResults(texts.map(t=>item(t))).text,expected);
assert.equal(texts.reduce(mergeSpeech,''),expected);
assert.equal(readSpeechResults([item('beli air galon'),item('beli air galon Rp10.000 dari BRI',false)]).text,expected);
assert.equal(readSpeechResults([item(expected),item('beli air galon',false)]).partial,'');
assert.equal(readSpeechResults([item('beli air galon Rp10.000 dari BRI'),item('beli kopi Rp20.000 dari BCA')]).text,expected+' beli kopi Rp20.000 dari BCA');
assert.equal(mergeSpeech('beli air galon Rp10.000 dari','dari BRI'),expected);
assert.equal(mergeSpeech('beli air galon Rp10000','beli air galon Rp10.000 dari BRI'),expected);
assert.equal(readSpeechResults([item('beli'),item('beli air',false)]).partial,'beli air');
assert.equal(readSpeechResults([item(expected,true,0)]).uncertain,true);
assert.equal(mergeSpeech('beli air galon Rp10.000','beli air galon Rp20.000'),'beli air galon Rp10.000 beli air galon Rp20.000');
console.log('Voice transcript regression tests passed.');

const repeated=readSpeechResults([item(expected+' '+expected)]);
assert.equal(repeated.text,expected);assert.equal(repeated.uncertain,true);
const revised=readSpeechResults([item(expected),item('beli air minum galon Rp10.000 dari BRI')]);
assert.equal(revised.text,'beli air minum galon Rp10.000 dari BRI');assert.equal(revised.uncertain,true);
assert.equal(readSpeechResults([item(expected),item('beli air galon Rp20.000 dari BRI')]).text,expected+' beli air galon Rp20.000 dari BRI');

// The application uses extensionless TS imports; resolve this one for Node's
// native type-strip runner without duplicating the real parser implementation.
const {registerHooks}=await import('node:module');
const hook=registerHooks({resolve(specifier,context,next){return next(specifier==='./receipt'&&context.parentURL?.endsWith('/lib/quick-entry.ts')?'./receipt.ts':specifier,context)}});
const {parseQuickEntries,quickAccount}=await import('../lib/quick-entry.ts');hook.deregister();
const voiceAccounts=[{id:'bri',type:'Bank',name:'Bank BRI'}];
for(const transcript of ['beli kopi 32.500, roti roma 14.000, sprit 14.000 dari bank BRI','beli kopi 32500 roti roma 14000 sprit 14000 dari bank BRI','beli kopi tiga puluh dua ribu lima ratus dan roti empat belas ribu dan sprit empat belas ribu dari bank BRI']){
 const drafts=parseQuickEntries(transcript);
 assert.equal(drafts.length,3);assert.deepEqual(drafts.map(d=>d.amount),[32500,14000,14000]);
 assert.equal(drafts.reduce((sum,d)=>sum+d.amount,0),60500);
 assert.ok(drafts.every(d=>d.type==='expense'&&d.category==='Makanan & Minuman'&&!d.reviewOnly&&quickAccount(d.accountHint,voiceAccounts)==='bri'));
}
assert.equal(parseQuickEntries('beli kopi 32.500 pakai BRI')[0].amount,32500);
assert.equal(parseQuickEntries('kopi 32.500 roti 14.000')[0].accountHint,undefined);
for(const bad of ['kopi 12.000 dari BRI roti 15.000 dari BCA','kopi 12.000 roti 15.000 total 27.000','kopi 12.000 kopi 12.000 dari BRI','kopi 12.000 roti 15.000 tapi belum bayar','beli dua kopi 12.000 roti 15.000','kopi 12000 roti 15000 dan susu'])assert.equal(parseQuickEntries(bad),null,bad);
assert.equal(quickAccount('BRI',[...voiceAccounts,{id:'other',type:'Bank',name:'BRI kedua'}]),undefined);
console.log('Voice batch regression checks passed.');
