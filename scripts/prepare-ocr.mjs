import {mkdir,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
const dir='public/ocr';
await mkdir(dir,{recursive:true});
const copy=(src,name)=>copyFile(src,join(dir,name));
await copy('node_modules/tesseract.js/dist/worker.min.js','worker.min.js');
await copy('node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt','worker.min.js.LICENSE.txt');
for(const prefix of ['tesseract-core-lstm','tesseract-core-simd-lstm','tesseract-core-relaxedsimd-lstm']){
 for(const extension of ['wasm.js','wasm'])await copy('node_modules/tesseract.js-core/'+prefix+'.'+extension,prefix+'.'+extension);
}
await copy('node_modules/tesseract.js-core/LICENSE','TESSERACT-CORE-LICENSE.txt');
for(const lang of ['ind','eng'])await copy('node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz',lang+'.traineddata.gz');
