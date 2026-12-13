// Generates a 128x128 PNG icon: navy rounded square with a white document
// page (folded corner + navy content lines).
// Usage: node make-icon.js <output-path>
const fs = require('fs');
const zlib = require('zlib');

const SIZE = 128;
const OUT = process.argv[2];

if (!OUT) {
  console.error('Usage: node make-icon.js <output-path>');
  process.exit(1);
}

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// --- RGBA buffer (0..255) ---
const px = [];
for (let i = 0; i < SIZE * SIZE * 4; i++) px.push(0);
function set(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const o = (y * SIZE + x) * 4;
  px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
}
function roundedRect(x0, y0, x1, y1, r, color) {
  for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      const cx = Math.max(x0 + r, Math.min(x1 - r, x));
      const cy = Math.max(y0 + r, Math.min(y1 - r, y));
      const d = Math.hypot(x - cx, y - cy);
      const inX = x >= x0 && x < x1;
      const inY = y >= y0 && y < y1;
      if (inX && inY && d <= r) set(x, y, color[0], color[1], color[2], 255);
    }
  }
}

// background: transparent canvas
// navy rounded square
roundedRect(6, 6, 122, 122, 24, [0x1e, 0x3a, 0x8a]);

// white document page (with folded top-right corner)
for (let y = 30; y < 96; y++) {
  for (let x = 46; x < 96; x++) {
    const foldTri = x >= 76 && y < 50 && (x - 76) > (y - 30);
    if (foldTri) set(x, y, 0xc9, 0xd3, 0xe3, 255); // folded flap (light grey-blue)
    else set(x, y, 0xff, 0xff, 0xff, 255);
  }
}

// navy content lines
const lines = [
  [56, 52, 84, 56],
  [56, 64, 90, 68],
  [56, 76, 86, 80],
  [56, 88, 70, 92],
];
for (const [x0, y0, x1, y1] of lines) {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) set(x, y, 0x1e, 0x3a, 0x8a, 255);
  }
}

// --- encode PNG ---
const header = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr.writeUInt8(8, 8);
ihdr.writeUInt8(6, 9);
ihdr.writeUInt8(0, 10);
ihdr.writeUInt8(0, 11);
ihdr.writeUInt8(0, 12);

const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  const row = y * (1 + SIZE * 4);
  raw[row] = 0;
  for (let x = 0; x < SIZE; x++) {
    const o = row + 1 + x * 4;
    const p = (y * SIZE + x) * 4;
    raw[o] = px[p]; raw[o + 1] = px[p + 1]; raw[o + 2] = px[p + 2]; raw[o + 3] = px[p + 3];
  }
}

const compressed = zlib.deflateSync(raw);
fs.writeFileSync(OUT, Buffer.concat([
  header,
  chunk('IHDR', ihdr),
  chunk('IDAT', compressed),
  chunk('IEND', Buffer.alloc(0)),
]));
console.log('wrote', OUT);
