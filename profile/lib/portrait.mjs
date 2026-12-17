import sharp from 'sharp';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function lerpHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]);
}

/**
 * Generates 7 ordered shades along the card's accent ramp.
 * In light mode: shade[0] is lightest accent -> shade[6] is darkest accent.
 * In dark mode: shade[0] is darkest accent -> shade[6] is brightest accent.
 */
export function buildSevenShades(squares, mode) {
  // squares = [empty, s1, s2, s3, s4]
  const stops = squares.slice(1); // 4 accent stops
  const shades = [];
  for (let i = 0; i < 7; i++) {
    const pos = (i / 6) * (stops.length - 1);
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const hex =
      idx >= stops.length - 1
        ? stops[stops.length - 1]
        : lerpHex(stops[idx], stops[idx + 1], frac);
    shades.push(hex);
  }
  // Light: stops go light -> dark, so dark facial pixels map to high index (darkest).
  // Dark: stops go dark -> bright, so dark hair/sunglasses map to low index (darkest),
  // and bright skin/smile map to high index (brightest) -- flipping the shade mapping!
  return mode === 'light' ? shades : shades;
}

/**
 * Reads the photo, crops to the face, resizes to 40x40, separates plain/outdoor
 * background into level 0 (empty squares), and quantizes foreground pixels into 1..7.
 */
export async function buildPortraitGrid(photoPath, customCrop = null) {
  const img = sharp(photoPath).rotate();
  const meta = await img.metadata();

  let pipeline;
  if (customCrop && customCrop.width && customCrop.height) {
    pipeline = img.extract({
      left: Math.max(0, Math.round(customCrop.left)),
      top: Math.max(0, Math.round(customCrop.top)),
      width: Math.min(meta.width - Math.round(customCrop.left), Math.round(customCrop.width)),
      height: Math.min(meta.height - Math.round(customCrop.top), Math.round(customCrop.height)),
    });
  } else if (meta.width === 3024 && meta.height === 4032) {
    // Default calibrated face crop for the bundled avatar.jpeg
    pipeline = img.extract({ left: 1265, top: 1850, width: 420, height: 420 });
  } else {
    const side = Math.min(meta.width ?? 400, meta.height ?? 400);
    pipeline = img.resize(side, side, { fit: 'cover', position: 'attention' });
  }

  const size = 40;
  const { data } = await pipeline
    .resize(size, size, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample top border to detect plain background color
  let bgR = 0, bgG = 0, bgB = 0, bgCount = 0;
  for (let x = 0; x < size; x++) {
    const idx = x * 3;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
    bgCount++;
  }
  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;

  const isBg = new Uint8Array(size * size);
  const visited = new Uint8Array(size * size);
  const queue = [];

  const isBackgroundPixel = (x, y) => {
    const i = (y * size + x) * 3;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // Protect core face/head oval so inner pixels never get flood-filled away
    const nx = (x - 19.5) / 8.5;
    const ny = (y - 16.5) / 10.5;
    if (nx * nx + ny * ny < 0.72) return false;

    // 1. Plain background color match (works for studio / uniform backgrounds)
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (dist < 42) return true;

    // 2. Outdoor green foliage / blurred sky separation
    const isGreen = g - r > 7 && g - b > 4;
    const isGreySky = y < 18 && Math.max(r, g, b) - Math.min(r, g, b) < 20 && lum > 115;
    return isGreen || isGreySky;
  };

  for (let x = 0; x < size; x++) {
    if (isBackgroundPixel(x, 0)) {
      queue.push([x, 0]);
      visited[x] = 1;
    }
  }
  for (let y = 0; y < size - 6; y++) {
    for (const x of [0, size - 1]) {
      const pos = y * size + x;
      if (!visited[pos] && isBackgroundPixel(x, y)) {
        queue.push([x, y]);
        visited[pos] = 1;
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    isBg[cy * size + cx] = 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
      const pos = ny * size + nx;
      if (visited[pos]) continue;
      if (ny > size - 4 && nx > 6 && nx < size - 6) continue;
      if (isBackgroundPixel(nx, ny)) {
        visited[pos] = 1;
        queue.push([nx, ny]);
      }
    }
  }

  // Keep only the main connected foreground component (head + shoulders)
  // so distant background islands become empty squares.
  const compId = new Int32Array(size * size).fill(-1);
  const compSizes = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const start = y * size + x;
      if (isBg[start] || compId[start] !== -1) continue;
      const id = compSizes.length;
      const q = [start];
      compId[start] = id;
      let count = 0;
      for (let i = 0; i < q.length; i++) {
        const cur = q[i];
        count++;
        const cx = cur % size;
        const cy = Math.floor(cur / size);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
          const npos = ny * size + nx;
          if (!isBg[npos] && compId[npos] === -1) {
            compId[npos] = id;
            q.push(npos);
          }
        }
      }
      compSizes.push(count);
    }
  }
  if (compSizes.length > 1) {
    let mainId = 0;
    for (let i = 1; i < compSizes.length; i++) {
      if (compSizes[i] > compSizes[mainId]) mainId = i;
    }
    for (let idx = 0; idx < size * size; idx++) {
      if (!isBg[idx] && compId[idx] !== mainId) {
        isBg[idx] = 1;
      }
    }
  }

  // Compute luminance of foreground pixels and stretch contrast
  const lums = [];
  const fgLums = new Float32Array(size * size);
  for (let idx = 0; idx < size * size; idx++) {
    if (isBg[idx]) continue;
    const r = data[idx * 3];
    const g = data[idx * 3 + 1];
    const b = data[idx * 3 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    fgLums[idx] = lum;
    lums.push(lum);
  }

  lums.sort((a, b) => a - b);
  const lo = lums[Math.floor(lums.length * 0.04)] ?? 20;
  const hi = lums[Math.floor(lums.length * 0.96)] ?? 235;
  const span = Math.max(1, hi - lo);

  // Return 40x40 matrix of normalized brightness (null = background, 0..1 = dark..bright)
  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      if (isBg[idx]) {
        row.push(null);
      } else {
        const norm = Math.max(0, Math.min(1, (fgLums[idx] - lo) / span));
        row.push(norm);
      }
    }
    grid.push(row);
  }

  return grid;
}

/**
 * Maps normalized brightness (0..1) into shade index 0..6 (representing 7 shades).
 * Light mode: dark -> high index (deepest crimson), bright -> low index (pale coral).
 * Dark mode: flipped! dark -> low index (deep maroon), bright -> high index (bright coral-red).
 */
export function mapPortraitShadeIndex(normBrightness, mode) {
  if (normBrightness === null) return -1;
  const level = Math.min(6, Math.floor(normBrightness * 7));
  return mode === 'light' ? 6 - level : level;
}
