import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({stdin:{contents:"export * from './lib/account';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false});
const {passwordChangeError,validCurrentPassword}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const old='OldPassword-Example123',next='NewPassword-Example456';
assert(validCurrentPassword(old));assert(!validCurrentPassword('too-short'));assert(!validCurrentPassword(null));assert(!validCurrentPassword('a'.repeat(129)));
assert.equal(passwordChangeError(old,next,next),null);
assert(passwordChangeError(old,old,old));assert(passwordChangeError(old,next,'not-matching'));assert(passwordChangeError(old,'short','short'));assert(passwordChangeError(null,next,next));
console.log('Passed: password validation, length, confirmation, and reuse checks.');
