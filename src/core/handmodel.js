// Модель рук MediaPipe Hand Landmarker (Apache-2.0): движок (WebAssembly) и модель лежат в приложении (build/mediapipe.js),
// грузятся при первом обращении, одна на приложение. Нужна терменвоксу (modules/theremin/hands.js) и снятию табов по видео
// (core/videolook.js).
import { log } from './log.js';

const asset = (p) => new URL('mediapipe/' + p, document.baseURI).href;
let landP = null;

export async function landmarker() {
  if (landP) return landP;
  landP = (async () => {
    const { HandLandmarker } = await import('@mediapipe/tasks-vision');
    const files = { wasmLoaderPath: asset('vision_wasm_internal.js'), wasmBinaryPath: asset('vision_wasm_internal.wasm') };
    const opts = (delegate) => ({ baseOptions: { modelAssetPath: asset('hand_landmarker.task'), delegate }, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    // видеокарта быстрее; если её нет (или WebGL недоступен) — процессор
    try { return await HandLandmarker.createFromOptions(files, opts('GPU')); } catch (e) { log('hands', 'видеокарта не подошла, руки считает процессор: ' + ((e && e.message) || e), 'w'); return HandLandmarker.createFromOptions(files, opts('CPU')); }
  })().catch((e) => { landP = null; throw e; });
  return landP;
}
