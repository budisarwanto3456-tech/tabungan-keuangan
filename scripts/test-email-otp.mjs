import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOtp,otpDigest,matchesOtp,otpMessage} from '../lib/email-otp-core.ts';
const secret='a'.repeat(64);
const id='11111111-1111-4111-8111-111111111111';
test('OTP is exactly six numeric characters including leading zeros',()=>{for(let i=0;i<100;i++)assert.match(createOtp(),/^\d{6}$/)});
test('OTP is bound to challenge, purpose and secret, and wrong codes are rejected',()=>{
 const good=otpDigest(id,'register','012345',secret);assert.match(good,/^[a-f0-9]{64}$/);
 assert.ok(matchesOtp(good,otpDigest(id,'register','012345',secret)));
 for(const bad of [otpDigest(id,'register','012346',secret),otpDigest(id,'reset','012345',secret),otpDigest('22222222-2222-4222-8222-222222222222','register','012345',secret),otpDigest(id,'register','012345','b'.repeat(64)),'invalid'])assert.equal(matchesOtp(good,bad),false);
 assert.throws(()=>otpDigest(id,'reset','123456','short'));
});
test('email contains purpose and expiry, does not embed a reset link',()=>{
 const verify=otpMessage('verify','012345'),reset=otpMessage('reset','987654');
 assert.match(verify.subject,/Verifikasi email/);assert.match(reset.subject,/Atur ulang/);
 assert.match(verify.text,/012345/);assert.match(reset.html,/987654/);assert.match(reset.text,/10 menit/);assert.doesNotMatch(reset.html,/href=/);
});
