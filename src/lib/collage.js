// Collage engine: lays photos out on a canvas sized for where they'll be posted.
// Cells are described in 0..1 units, so every layout works at every format.

export const FORMATS = [
  { id: 'story', label: 'Story', sub: '9:16 · 1080×1920', w: 1080, h: 1920, safe: { top: 210, bottom: 280 } },
  { id: 'post', label: 'Post', sub: '4:5 · 1080×1350', w: 1080, h: 1350 },
  { id: 'square', label: 'Square', sub: '1:1 · 1080×1080', w: 1080, h: 1080 },
  { id: 'wide', label: 'Wide', sub: '16:9 · 1920×1080', w: 1920, h: 1080 },
];

const grid = (cols, rows) => {
  const cells = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) cells.push([c / cols, r / rows, 1 / cols, 1 / rows]);
  return cells;
};

// layouts by number of photos
export const LAYOUTS = {
  1: [{ id: 'single', label: 'Single', cells: [[0, 0, 1, 1]] }],
  2: [
    { id: 'stack', label: 'Stacked', cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
    { id: 'side', label: 'Side by side', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  ],
  3: [
    { id: 'top-big', label: 'Big top', cells: [[0, 0, 1, 0.6], [0, 0.6, 0.5, 0.4], [0.5, 0.6, 0.5, 0.4]] },
    { id: 'left-big', label: 'Big left', cells: [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]] },
    { id: 'rows', label: 'Rows', cells: grid(1, 3) },
  ],
  4: [
    { id: 'grid', label: 'Grid', cells: grid(2, 2) },
    { id: 'feature', label: 'Feature', cells: [[0, 0, 1, 0.58], [0, 0.58, 1 / 3, 0.42], [1 / 3, 0.58, 1 / 3, 0.42], [2 / 3, 0.58, 1 / 3, 0.42]] },
    { id: 'rows', label: 'Rows', cells: grid(1, 4) },
  ],
  5: [
    { id: 'two-three', label: '2 + 3', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1 / 3, 0.5], [1 / 3, 0.5, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]] },
    { id: 'big-left', label: 'Big left', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.25, 0.5], [0.75, 0, 0.25, 0.5], [0.5, 0.5, 0.25, 0.5], [0.75, 0.5, 0.25, 0.5]] },
  ],
  6: [
    { id: 'grid-2x3', label: '2 × 3', cells: grid(2, 3) },
    { id: 'grid-3x2', label: '3 × 2', cells: grid(3, 2) },
  ],
};

export const MAX_PHOTOS = 6;

export const BACKGROUNDS = [
  { id: 'cream', label: 'Cream', color: '#F8F1E5' },
  { id: 'white', label: 'White', color: '#FFFFFF' },
  { id: 'wine', label: 'Burgundy', color: '#5A1625' },
  { id: 'maroon', label: 'Deep maroon', color: '#3B0D18' },
  { id: 'gold', label: 'Gold', color: '#C9A96E' },
  { id: 'black', label: 'Black', color: '#111111' },
];

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Fill the cell with the image (cover). Crops lean towards the top, where faces usually are.
function drawCover(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) * 0.35;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

const isDark = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 140;
};

/**
 * images: array of <img>/<canvas>, or null where a photo couldn't be loaded.
 * opts: { format, layout, gap, radius, bg, caption, safe }
 */
export function drawCollage(canvas, images, opts) {
  const { format, layout, gap, radius, bg, caption, safe } = opts;
  const W = format.w;
  const H = format.h;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const margin = Math.max(gap, 24);
  const captionH = caption ? Math.round(Math.min(W, H) * 0.12) : 0;
  const top = margin + (safe && format.safe ? format.safe.top : 0);
  const bottom = margin + captionH + (safe && format.safe ? format.safe.bottom : 0);
  const area = { x: margin, y: top, w: W - margin * 2, h: H - top - bottom };

  // grow the area by half a gap so the outer edge keeps the margin
  const half = gap / 2;
  const ax = area.x - half;
  const ay = area.y - half;
  const aw = area.w + gap;
  const ah = area.h + gap;

  layout.cells.forEach(([cx, cy, cw, ch], i) => {
    const x = ax + cx * aw + half;
    const y = ay + cy * ah + half;
    const w = cw * aw - gap;
    const h = ch * ah - gap;
    ctx.save();
    roundRect(ctx, x, y, w, h, radius);
    ctx.clip();
    const img = images[i];
    if (img) {
      drawCover(ctx, img, x, y, w, h);
    } else {
      ctx.fillStyle = 'rgba(128,128,128,.25)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  });

  if (caption) {
    const size = Math.round(captionH * 0.62);
    ctx.fillStyle = isDark(bg) ? '#F8F1E5' : '#3B0D18';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${size}px "Cormorant Garamond", Georgia, serif`;
    // centred in the band between the photos and the bottom margin
    const textY = area.y + area.h + (margin + captionH) / 2;
    let text = caption;
    while (ctx.measureText(text).width > W - margin * 2 && text.length > 4) text = `${text.slice(0, -2)}…`;
    ctx.fillText(text, W / 2, textY);
  }
  return canvas;
}
