import { encodeRgba } from './encoder.mjs';
self.onmessage = async ({ data: { pixels, width, height } }) => {
  try {
    const bytes = await encodeRgba(new Uint8Array(pixels), width, height);
    self.postMessage({ bytes: bytes.buffer }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  }
};
