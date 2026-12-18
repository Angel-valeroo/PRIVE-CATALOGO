import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import createCodec from '../admin/vendor/webp/webp-codec.mjs';
import { encodeRgba } from '../admin/vendor/webp/encoder.mjs';
const codec = await createCodec({ wasmBinary: fs.readFileSync(new URL('../admin/vendor/webp/webp_codec.wasm', import.meta.url)) });
const pixels = Uint8Array.from([255,0,0,0, 255,0,0,127, 255,0,0,255, 0,255,0,255, 0,255,0,64, 0,0,255,0]);
const admin = fs.readFileSync(new URL('../admin/admin.js', import.meta.url),'utf8');
const code = admin.slice(admin.indexOf('  async function requireWebpBlob('),admin.indexOf('  async function convertImageToWebp('));
const context = vm.createContext({ Blob, setTimeout, clearTimeout, console: {error(){},warn(){}} });
vm.runInContext(code, context);
const convert=vm.runInContext('encodeCanvasWebp',context);
const valid= new Blob([await encodeRgba(pixels,3,2,{codecOverride:codec})],{type:'image/webp'});
let fallbacks=0;
const fallback=async (_ctx,w,h)=>{fallbacks++;return new Blob([await encodeRgba(pixels,w,h,{codecOverride:codec})],{type:'image/webp'})};
assert.equal(await convert({toBlob:cb=>cb(valid)},null,3,2,fallback),valid);
assert.equal(fallbacks,0);
for(const toBlob of [cb=>cb(new Blob([new Uint8Array(20)],{type:'image/png'})),cb=>cb(null),()=>{throw Error('Safari does not support this type')},cb=>cb(new Blob([new Uint8Array(20)],{type:'image/webp'}))]) {
  const blob=await convert({toBlob},null,3,2,fallback);
  assert.equal(blob.type,'image/webp');
  const bytes=new Uint8Array(await blob.arrayBuffer());
  assert.equal(Buffer.from(bytes.subarray(0,4)).toString(),'RIFF');
  assert.equal(Buffer.from(bytes.subarray(8,12)).toString(),'WEBP');
  // Decode the actual WASM output to check dimensions and alpha values.
  const inPtr=codec._malloc(bytes.length),wPtr=codec._malloc(4),hPtr=codec._malloc(4);
  let outPtr=0;
  try {
    codec.HEAPU8.set(bytes,inPtr);outPtr=codec._webp_decode_rgba(inPtr,bytes.length,wPtr,hPtr);
    assert.ok(outPtr);assert.equal(codec.HEAPU32[wPtr>>>2],3);assert.equal(codec.HEAPU32[hPtr>>>2],2);
    assert.deepEqual([...codec.HEAPU8.subarray(outPtr,outPtr+24)].filter((_,i)=>i%4===3),[0,127,255,255,64,0]);
  } finally { if(outPtr)codec._webp_free(outPtr);for(const ptr of [inPtr,wPtr,hPtr])codec._free(ptr); }
}
assert.equal(fallbacks,4);
await assert.rejects(convert({toBlob:cb=>cb(null)},null,3,2,async()=>{throw Error('network')}),/No se pudo preparar la imagen/);
assert.match(admin,/return encodeCanvasWebp\(canvas, ctx, width, height\)/);
assert.match(admin,/await requireWebpBlob\(blob\)/);
console.log('PASS native output, Safari PNG fallback, null/throw/fake MIME fallback, actual WebP decode, exact alpha, both encoders failing safely');
