import { InferenceSession, Tensor, env } from 'onnxruntime-web/wasm';
import wasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import loader from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';

env.wasm.wasmPaths = {
  mjs: new URL(loader, self.location.href).href,
  wasm: new URL(wasm, self.location.href).href,
};
env.wasm.numThreads = 1;
const side = 128,
  area = side * side;
// Both passes run sequentially in this single-photo worker, terminated by Photo.
let session: InferenceSession | undefined;
self.onmessage = async ({ data }: MessageEvent<Uint8ClampedArray>) => {
  try {
    session ??= await InferenceSession.create('/photo/nails-v1.onnx', {
      executionProviders: ['wasm'],
    });
    const mask = new Float32Array(area);
    // Average predictions in the original coordinates to reduce jagged, asymmetric edges.
    for (const flip of [0, 127, 16256, 16383]) {
      const input = new Float32Array(3 * area);
      for (let i = 0; i < area; i++)
        for (let c = 0; c < 3; c++) input[c * area + i] = data[(i ^ flip) * 4 + c] / 127.5 - 1;
      const { mask: output } = await session.run({
        photo: new Tensor('float32', input, [1, 3, side, side]),
      });
      const prediction = output.data as Float32Array;
      for (let i = 0; i < area; i++) mask[i] += prediction[i ^ flip] / 4;
    }
    self.postMessage(mask);
  } catch {
    self.postMessage(null);
  }
};
