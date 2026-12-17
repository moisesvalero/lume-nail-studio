import { HandLandmarker } from '@mediapipe/tasks-vision';
import wasmBinaryPath from '../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import wasmLoaderPath from '../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';

let detector: Promise<HandLandmarker> | undefined;
export async function hands(photo: HTMLCanvasElement) {
  detector ??= HandLandmarker.createFromOptions(
    { wasmBinaryPath, wasmLoaderPath },
    {
      baseOptions: { modelAssetPath: '/photo/hand-v1.task', delegate: 'CPU' },
      runningMode: 'IMAGE',
      numHands: 2,
      minHandDetectionConfidence: 0.45,
      minHandPresenceConfidence: 0.5,
    },
  ).catch((error) => {
    detector = undefined;
    throw error;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const model = await Promise.race([
    detector,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Hand model load timeout')), 25000);
    }),
  ]).finally(() => clearTimeout(timer));
  const result = model.detect(photo);
  return {
    side: result.handedness[0]?.[0]?.categoryName,
    points: result.landmarks.map((hand) =>
      hand.map((p) => ({ x: p.x * photo.width, y: p.y * photo.height, z: p.z * photo.width })),
    ),
  };
}
