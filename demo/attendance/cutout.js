// Removes the background from a portrait photo, fully offline. ISNet (small) model through onnxruntime-web.
// cutout(file) -> PNG data URL with a transparent background, trimmed to the child.
let ready;
const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src)); document.head.appendChild(s); });
async function session(base) {
  if (!window.ort) await load(base + 'ort/ort.wasm.min.js');
  ort.env.wasm.wasmPaths = base + 'ort/'; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
  const r = await fetch(base + 'isnet-small.onnx'); if (!r.ok) throw new Error('The background remover is not installed');
  return ort.InferenceSession.create(await r.arrayBuffer(), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export async function cutout(file, { base = '/bg/', maxH = 900 } = {}) {
  ready ||= session(base).catch((e) => { ready = null; throw e; });
  const sess = await ready;
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxH / bmp.height), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
  const src = canvas(W, H), sc = src.getContext('2d', { willReadFrequently: true }); sc.drawImage(bmp, 0, 0, W, H);
  const S = 1024, sq = canvas(S, S), qc = sq.getContext('2d', { willReadFrequently: true }); qc.drawImage(bmp, 0, 0, S, S);
  const px = qc.getImageData(0, 0, S, S).data, f = new Float32Array(3 * S * S), n = S * S;
  for (let i = 0, j = 0; i < px.length; i += 4, j++) { f[j] = (px[i] - 128) / 256; f[j + n] = (px[i + 1] - 128) / 256; f[j + 2 * n] = (px[i + 2] - 128) / 256; }
  const out = await sess.run({ input: new ort.Tensor('float32', f, [1, 3, S, S]) });
  const m = out[Object.keys(out)[0]].data, mc = canvas(S, S), md = mc.getContext('2d').createImageData(S, S);
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { if (m[i] < lo) lo = m[i]; if (m[i] > hi) hi = m[i]; }
  for (let i = 0; i < n; i++) { const a = Math.round(((m[i] - lo) / (hi - lo || 1)) * 255); md.data[4 * i + 3] = a; }
  mc.getContext('2d').putImageData(md, 0, 0);
  const big = canvas(W, H), bc = big.getContext('2d'); bc.drawImage(mc, 0, 0, W, H); // mask scaled up smoothly
  const mask = bc.getImageData(0, 0, W, H).data, img = sc.getImageData(0, 0, W, H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < W * H; i++) { const a = mask[4 * i + 3]; img.data[4 * i + 3] = a; if (a > 40) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 <= x0 || y1 <= y0) throw new Error('No person found in this photo');
  sc.putImageData(img, 0, 0);
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(src, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL('image/png');
}
