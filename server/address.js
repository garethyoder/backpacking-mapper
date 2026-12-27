"use strict";
// The web address on the page: the link under "Send to phone", and its QR code. When the address changes, run
//   node server/address.js https://the.new.address/
// Everything else on the page takes it from that link. The README gets it too.
const fs = require("node:fs"), path = require("node:path");

// ---------- the QR code ----------
// Error correction level M, for up to 106 letters. By size: all bytes, and the bytes and blocks of error correction.
const SIZES = [null, [26, 10, 1], [44, 16, 1], [70, 26, 1], [100, 18, 2], [134, 24, 2], [172, 16, 4]];
const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

// Multiply in the field that the error correction counts in.
function times(a, b) {
  let out = 0;
  for (let i = 7; i >= 0; i--) out = (out << 1) ^ ((out >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return out;
}
function correction(data, count) {
  let divisor = [...Array(count - 1).fill(0), 1], root = 1;
  for (let i = 0; i < count; i++) {
    divisor = divisor.map((v, k) => times(v, root) ^ (divisor[k + 1] ?? 0));
    root = times(root, 2);
  }
  const rest = Array(count).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    divisor.forEach((v, k) => { rest[k] ^= times(v, factor); });
  }
  return rest;
}
// All bytes in the order in which they are drawn.
function bytesOf(text) {
  const own = [...Buffer.from(text)], version = SIZES.findIndex((s) => s && s[0] - s[1] * s[2] >= own.length + 2);
  if (version < 1) throw new Error("This address is too long for the QR code.");
  const [all, extra, blocks] = SIZES[version], room = all - extra * blocks;
  // "4" says that bytes follow, then how many. Those four bits shift everything by half a byte.
  const half = [4, own.length >> 4, own.length & 15, ...own.flatMap((b) => [b >> 4, b & 15]), 0];
  const data = Array.from({ length: half.length / 2 }, (_, i) => half[2 * i] * 16 + half[2 * i + 1]);
  for (let fill = 0xec; data.length < room; fill ^= 0xec ^ 0x11) data.push(fill);
  const parts = Array.from({ length: blocks }, (_, i) => data.slice((i * room) / blocks, ((i + 1) * room) / blocks)), ends = parts.map((part) => correction(part, extra));
  const woven = (rows) => rows[0].flatMap((_, i) => rows.map((row) => row[i]));
  return { version, bytes: [...woven(parts), ...woven(ends)] };
}
// The squares: 1 is dark, 0 is light. `fixed` are the ones that every code has, and that no mask changes.
function draw(text) {
  const { version, bytes } = bytesOf(text), size = 17 + 4 * version, grid = Array.from({ length: size }, () => Array(size).fill(0)), fixed = grid.map((row) => row.map(() => false));
  const put = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = Number(dark); fixed[y][x] = true; } };
  for (let i = 0; i < size; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const far = Math.max(Math.abs(dx), Math.abs(dy)); put(cx + dx, cy + dy, far !== 2 && far !== 4); }
  if (version > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) put(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  // Which mask it is, twice.
  const mark = (mask) => {
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = ((mask << 10) | rest) ^ 0x5412, bit = (i) => (bits >>> i) & 1;
    for (let i = 0; i < 6; i++) put(8, i, bit(i));
    put(8, 7, bit(6)); put(8, 8, bit(7)); put(7, 8, bit(8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) put(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) put(8, size - 15 + i, bit(i));
    put(8, size - 8, 1);
  };
  mark(0);
  // Up and down in columns of two, from the right.
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) for (const x of [right, right - 1]) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - i : i;
      if (!fixed[y][x] && n < bytes.length * 8) { grid[y][x] = (bytes[n >> 3] >>> (7 - (n & 7))) & 1; n++; }
    }
  }
  const flip = (mask) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) grid[y][x] ^= 1; };
  // The mask that leaves the fewest patterns that confuse a camera.
  const trouble = () => {
    const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))].map((line) => line.join(""));
    let sum = 0, dark = 0;
    for (const line of lines) {
      for (const [run] of line.matchAll(/0{5,}|1{5,}/g)) sum += run.length - 2;
      for (const _ of `0000${line}0000`.matchAll(/(?=00001011101|10111010000)/g)) sum += 40;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      dark += grid[y][x];
      if (x && y && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y - 1][x - 1]) sum += 3;
    }
    return sum + 10 * Math.floor(Math.abs((dark * 20) / size ** 2 - 10));
  };
  const tried = MASKS.map((_, mask) => { flip(mask); mark(mask); const bad = trouble(); flip(mask); return { mask, bad }; }).sort((a, b) => a.bad - b.bad)[0].mask;
  flip(tried);
  mark(tried);
  return grid;
}
function svg(text) {
  const grid = draw(text), wide = grid.length + 8;
  const dark = grid.flatMap((row, y) => [...row.join("").matchAll(/1+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join("");
  return `<svg id="qr" viewBox="-4 -4 ${wide} ${wide}" role="img" aria-label="QR code for the link below" shape-rendering="crispEdges"><path d="M-4-4h${wide}v${wide}h-${wide}z" fill="#fff"/><path d="${dark}"/></svg>`;
}

// ---------- the page ----------
const LINK = /(<a id="send-link" href=")([^"]+)("[^>]*>)[^<]*(<\/a>)/, CODE = /<svg id="qr"[\s\S]*?<\/svg>/;
const of = (html) => html.match(LINK)[2];
function put(html, address) {
  if (!/^https:\/\/[a-z0-9.-]+\/[\w/-]*$/.test(address)) throw new Error(`Not an address for this map: ${address}`);
  if (!LINK.test(html) || !CODE.test(html)) throw new Error("The link or the QR code is missing on the page.");
  return html.replace(LINK, (_, open, old, rest, close) => `${open}${address}${rest}${address.replace(/^https:\/\/|\/$/g, "")}${close}`).replace(CODE, () => svg(address));
}
module.exports = { of, put, svg, draw };

if (require.main === module) {
  const [page, readme] = ["index.html", "README.md"].map((name) => path.join(__dirname, "..", name)), html = fs.readFileSync(page, "utf8"), to = process.argv[2] ?? "";
  fs.writeFileSync(page, put(html, to));
  fs.writeFileSync(readme, fs.readFileSync(readme, "utf8").replaceAll(of(html), to));
  console.log(`The page and the README now lead to ${to}`);
}
