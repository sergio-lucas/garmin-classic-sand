'use strict';
// Minimal PNG writer. Writes opaque images as 24-bit RGB and fonts as 8-bit greyscale,
// the format BMFont exports and the Connect IQ font compiler reads.
const zlib = require('zlib');
const crc = (buf) => zlib.crc32 ? zlib.crc32(buf) : crcTable(buf);
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crcTable(buf) { let c = 0xffffffff; for (const b of buf) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}
/** channels: 1 = grey (red channel), 3 = RGB, 4 = RGBA. rgba is always 4 bytes per pixel. */
function encode(rgba, w, h, channels) {
  const raw = Buffer.alloc((w * channels + 1) * h);
  let o = 0;
  for (let y = 0; y < h; y++) {
    // Sub filter: smooth images compress better
    raw[o++] = channels === 1 ? 0 : 1;
    for (let x = 0; x < w; x++) for (let c = 0; c < channels; c++) {
      const v = rgba[(y * w + x) * 4 + c], left = channels > 1 && x ? rgba[(y * w + x - 1) * 4 + c] : 0;
      raw[o++] = (v - left) & 255;
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = { 1: 0, 3: 2, 4: 6 }[channels];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const fromCanvas = (canvas, channels) =>
  encode(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, channels);
module.exports = { encode, fromCanvas };
