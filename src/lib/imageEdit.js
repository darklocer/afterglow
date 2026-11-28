// Photo editing engine. Everything runs on a <canvas> in the browser, with a
// plain per-pixel pipeline so it behaves the same in every browser (CSS/canvas
// `filter` support is not consistent on Safari).
//
//   renderEdit(source, params, target)  draws the edited picture into `target`
//
// `source` is an <img> or <canvas>. Nothing is uploaded.

export const DEFAULTS = {
  brightness: 0, // -100..100
  contrast: 0, // -100..100
  saturation: 0, // -100..100
  hue: 0, // -180..180 degrees
  warmth: 0, // -100..100 (negative = cooler)
  fade: 0, // 0..100
  vignette: 0, // 0..100
  rotate: 0, // 0 | 90 | 180 | 270
  flip: false,
};

// Sliders shown in the editor, in order.
export const CONTROLS = [
  { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'hue', label: 'Hue', min: -180, max: 180, unit: '°' },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
  { key: 'fade', label: 'Fade', min: 0, max: 100 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
];

export const PRESETS = [
  { id: 'original', label: 'Original', values: {} },
  { id: 'warm', label: 'Warm', values: { warmth: 35, saturation: 10, contrast: 8 } },
  { id: 'golden', label: 'Golden', values: { warmth: 55, brightness: 6, fade: 14, vignette: 25 } },
  { id: 'cool', label: 'Cool', values: { warmth: -40, saturation: -5, contrast: 6 } },
  { id: 'vivid', label: 'Vivid', values: { saturation: 45, contrast: 18 } },
  { id: 'soft', label: 'Soft', values: { contrast: -18, brightness: 8, fade: 22, saturation: -8 } },
  { id: 'vintage', label: 'Vintage', values: { warmth: 28, saturation: -22, fade: 38, vignette: 35, contrast: -6 } },
  { id: 'noir', label: 'Noir', values: { saturation: -100, contrast: 28, vignette: 30 } },
];

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function applyAdjust(imageData, p) {
  const { data, width, height } = imageData;

  const rad = (p.hue * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const doHue = p.hue !== 0;
  const m = [
    0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
    0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14, 0.072 - cos * 0.072 - sin * 0.283,
    0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
  ];

  const sat = 1 + p.saturation / 100;
  const add = p.brightness * 1.5;
  const contrast = p.contrast >= 0 ? 1 + p.contrast / 50 : 1 + p.contrast / 100;
  const warm = p.warmth * 0.4;
  const fade = p.fade / 100;
  const vig = p.vignette / 100;
  const cx = width / 2;
  const cy = height / 2;
  const maxD = Math.hypot(cx, cy) || 1;

  for (let i = 0, y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      if (doHue) {
        const nr = r * m[0] + g * m[1] + b * m[2];
        const ng = r * m[3] + g * m[4] + b * m[5];
        const nb = r * m[6] + g * m[7] + b * m[8];
        r = nr; g = ng; b = nb;
      }
      if (sat !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * sat;
        g = l + (g - l) * sat;
        b = l + (b - l) * sat;
      }
      r = (r - 128) * contrast + 128 + add;
      g = (g - 128) * contrast + 128 + add;
      b = (b - 128) * contrast + 128 + add;

      if (warm) {
        r += warm;
        g += warm * 0.1;
        b -= warm;
      }
      if (fade) {
        const k = 1 - 0.22 * fade;
        const lift = 48 * fade;
        r = r * k + lift;
        g = g * k + lift;
        b = b * k + lift;
      }
      if (vig) {
        const d = Math.hypot(x - cx, y - cy) / maxD;
        const t = Math.min(1, Math.max(0, (d - 0.35) / 0.65));
        const f = 1 - vig * 0.85 * t * t;
        r *= f; g *= f; b *= f;
      }

      data[i] = clamp(r);
      data[i + 1] = clamp(g);
      data[i + 2] = clamp(b);
    }
  }
  return imageData;
}

// Draw `source` into `target` with rotation/flip, then run the pixel pipeline.
export function renderEdit(source, params, target) {
  const sw = source.naturalWidth || source.width;
  const sh = source.naturalHeight || source.height;
  const turned = params.rotate === 90 || params.rotate === 270;
  target.width = turned ? sh : sw;
  target.height = turned ? sw : sh;

  const ctx = target.getContext('2d', { willReadFrequently: true });
  ctx.save();
  ctx.translate(target.width / 2, target.height / 2);
  ctx.rotate((params.rotate * Math.PI) / 180);
  if (params.flip) ctx.scale(-1, 1);
  ctx.drawImage(source, -sw / 2, -sh / 2);
  ctx.restore();

  const unchanged =
    !params.brightness && !params.contrast && !params.saturation && !params.hue &&
    !params.warmth && !params.fade && !params.vignette;
  if (!unchanged) {
    ctx.putImageData(applyAdjust(ctx.getImageData(0, 0, target.width, target.height), params), 0, 0);
  }
  return target;
}

// Browsers refuse to read pixels from images served without CORS permission.
export function canReadPixels(source) {
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext('2d');
    ctx.drawImage(source, 0, 0, 1, 1);
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}
