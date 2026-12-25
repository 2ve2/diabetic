import { unzlibSync } from 'fflate';

export type DecodedImage = {
  width: number;
  height: number;
  /** 1 gray, 2 gray + alpha, 3 RGB, 4 RGBA. */
  channels: 1 | 2 | 3 | 4;
  /** 8-bit samples, row by row, `channels` per pixel. */
  data: Uint8Array;
};

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, DecodedImage['channels']> = { 0: 1, 2: 3, 4: 2, 6: 4 };

/**
 * Decode a non-interlaced, non-palette PNG with 8 or 16 bits per sample.
 * That covers what expo-image-manipulator writes. 16-bit samples keep their high byte.
 * Throws on anything else.
 */
export function decodePng(bytes: Uint8Array): DecodedImage {
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b)) throw new Error('not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let channels: DecodedImage['channels'] | undefined;
  const idat: Uint8Array[] = [];

  for (let pos = 8; pos + 8 <= bytes.length; ) {
    const length = view.getUint32(pos);
    const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
    const start = pos + 8;
    if (start + length > bytes.length) throw new Error('truncated PNG');
    if (type === 'IHDR') {
      width = view.getUint32(start);
      height = view.getUint32(start + 4);
      bitDepth = bytes[start + 8];
      channels = CHANNELS[bytes[start + 9]];
      if (!channels) throw new Error(`unsupported PNG color type ${bytes[start + 9]}`);
      if (bitDepth !== 8 && bitDepth !== 16) throw new Error(`unsupported PNG bit depth ${bitDepth}`);
      if (bytes[start + 12] !== 0) throw new Error('interlaced PNG');
    } else if (type === 'IDAT') {
      idat.push(bytes.subarray(start, start + length));
    } else if (type === 'IEND') {
      break;
    }
    pos = start + length + 4; // skip CRC
  }
  if (!channels || width === 0 || height === 0 || idat.length === 0) throw new Error('incomplete PNG');

  const raw = unzlibSync(concat(idat));
  const bpp = (channels * bitDepth) / 8; // bytes per pixel, at least 1
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) throw new Error('short PNG data');

  const rows = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const out = y * stride;
    const prev = out - stride; // previous unfiltered row, invalid when y = 0
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? rows[out + x - bpp] : 0;
      const b = y > 0 ? rows[prev + x] : 0;
      const c = x >= bpp && y > 0 ? rows[prev + x - bpp] : 0;
      let v = raw[src + x];
      switch (filter) {
        case 0:
          break;
        case 1:
          v += a;
          break;
        case 2:
          v += b;
          break;
        case 3:
          v += (a + b) >> 1;
          break;
        case 4:
          v += paeth(a, b, c);
          break;
        default:
          throw new Error(`bad PNG filter ${filter}`);
      }
      rows[out + x] = v; // Uint8Array wraps mod 256
    }
  }

  if (bitDepth === 8) return { width, height, channels, data: rows };
  const data = new Uint8Array(width * height * channels);
  for (let i = 0; i < data.length; i++) data[i] = rows[i * 2];
  return { width, height, channels, data };
}

function paeth(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function concat(parts: Uint8Array[]) {
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
