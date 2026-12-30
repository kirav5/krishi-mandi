// Browser stand-in for the three things the server code takes from node:crypto.
// Used only by the static (GitHub Pages) build, through an import map.

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function randomBytes(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return { toString: () => hex(bytes) };
}

export function randomInt(min, max) {
  const span = max - min;
  const limit = Math.floor(0x100000000 / span) * span;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return min + (buf[0] % span);
}

// NOT a real SHA-256. The server only uses the hash to derive made-up demo
// document numbers from a phone number, so any stable 32-byte mix will do here.
export function createHash() {
  let text = '';
  return {
    update(s) { text += String(s); return this; },
    digest() {
      let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0xdeadbeef, h4 = 0x41c6ce57;
      for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 0x01000193);
        h2 = Math.imul(h2 ^ c, 0x85ebca6b);
        h3 = Math.imul(h3 ^ c, 0xc2b2ae35);
        h4 = Math.imul(h4 ^ c, 0x27d4eb2f);
      }
      const out = new Uint8Array(32);
      let a = h1, b = h2, c2 = h3, d = h4;
      for (let i = 0; i < 32; i++) {
        a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + b | 0;
        b = Math.imul(b ^ (b >>> 13), 0x297a2d39) + c2 | 0;
        c2 = Math.imul(c2 ^ (c2 >>> 16), 0x45d9f3b) + d | 0;
        d = (d + a + i) | 0;
        out[i] = (a ^ b ^ c2 ^ d) & 0xff;
      }
      return hex(out);
    },
  };
}
