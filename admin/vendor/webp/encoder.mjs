// Browser fallback for canvases that silently export PNG when requested to export WebP.
// Vendored libwebp WASM and Emscripten glue from playwright-core 1.62.1.
import createCodec from './webp-codec.mjs';
let codec;
async function getCodec() {
  if (!codec) {
    codec = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch(new URL('./webp_codec.wasm', import.meta.url), { credentials: 'same-origin', signal: controller.signal });
        if (!response.ok) throw new Error(`No se pudo cargar el codificador WebP (${response.status}).`);
        // Supplying bytes also works if the hosting server sends a generic MIME type.
        return await createCodec({ wasmBinary: new Uint8Array(await response.arrayBuffer()) });
      } finally { clearTimeout(timer); }
    })().catch(error => { codec = null; throw error; });
  }
  return codec;
}
export async function encodeRgba(data, width, height, { quality = 97, codecOverride } = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 2400 || height > 2400 || data.length !== width * height * 4) throw new Error('Dimensiones de imagen inválidas.');
  const m = codecOverride || await getCodec();
  let input = 0, sizePtr = 0, output = 0;
  try {
    input = m._malloc(data.length);
    sizePtr = m._malloc(4);
    if (!input || !sizePtr) throw new Error('Memoria insuficiente al convertir la imagen.');
    m.HEAPU8.set(data, input);
    m.HEAPU32[sizePtr >>> 2] = 0;
    output = m._webp_encode_rgba(input, width, height, quality, 0, sizePtr);
    const length = m.HEAPU32[sizePtr >>> 2];
    if (!output || !length) throw new Error('No fue posible codificar la imagen en WebP.');
    return m.HEAPU8.slice(output, output + length);
  } finally {
    if (output) m._webp_free(output);
    if (input) m._free(input);
    if (sizePtr) m._free(sizePtr);
  }
}
