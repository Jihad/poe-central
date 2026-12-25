// Unpacks the passive tree pictures that ship with Path of Building into data/nodes/<name>.png.
// They are DDS texture arrays (BC1), one layer per picture, packed with zstd.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = path.join(import.meta.dirname, ".."), pob = path.join(root, "engine/pob"), out = path.join(root, "data/nodes");
const rank = (v) => v.split("_").reduce((t, n) => t * 1000 + Number(n), 0);
const tree = readdirSync(path.join(pob, "src/TreeData")).filter((d) => /^\d+_\d+$/.test(d)).sort((a, b) => rank(b) - rank(a))[0];
const sheets = JSON.parse(readFileSync(path.join(pob, "src/TreeData", tree, "tree.json"), "utf8")).ddsCoords;
const big = { maxBuffer: 512 * 1024 * 1024 };
const unzstd = (b) => zlib.zstdDecompressSync?.(b) ?? execFileSync("zstd", ["-dcq"], { input: b, ...big });

function bc1(src, w, h) {
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0, o = 0; y < h; y += 4) for (let x = 0; x < w; x += 4, o += 8) {
    const c0 = src.readUInt16LE(o), c1 = src.readUInt16LE(o + 2), bits = src.readUInt32LE(o + 4);
    const rgb = (c) => [((c >> 11) * 255) / 31, (((c >> 5) & 63) * 255) / 63, ((c & 31) * 255) / 31], a = rgb(c0), b = rgb(c1);
    const mix = (p, q, d) => [...a.map((v, i) => (v * p + b[i] * q) / d), 255];
    const pal = [[...a, 255], [...b, 255], ...(c0 > c1 ? [mix(2, 1, 3), mix(1, 2, 3)] : [mix(1, 1, 2), [0, 0, 0, 0]])];
    for (let i = 0; i < 16; i++) { const X = x + (i & 3), Y = y + (i >> 2); if (X < w && Y < h) px.set(pal[(bits >>> (i * 2)) & 3].map(Math.round), (Y * w + X) * 4); }
  }
  return px;
}
function png(px, w, h) {
  const rows = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(rows, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(zlib.crc32(body)); return Buffer.concat([n, body, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const fresh = `${out}.new`;
rmSync(fresh, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true });
let count = 0;
for (const [sheet, names] of Object.entries(sheets)) {
  if (!/^skills_\d+_\d+_BC1\.dds\.zst$/.test(sheet)) continue;
  const dds = unzstd(execFileSync("git", ["-C", pob, "show", `HEAD:src/TreeData/${tree}/${sheet}`], big));
  const h = dds.readUInt32LE(12), w = dds.readUInt32LE(16), mips = Math.max(1, dds.readUInt32LE(28)), layers = dds.readUInt32LE(140), size = (a, b) => Math.max(1, Math.ceil(a / 4)) * Math.max(1, Math.ceil(b / 4)) * 8;
  let step = 0; for (let m = 0; m < mips; m++) step += size(Math.max(1, w >> m), Math.max(1, h >> m));
  if (148 + step * layers !== dds.length) throw new Error(`${sheet} has an unexpected size`);
  for (const [file, layer] of Object.entries(names)) {
    const from = 148 + step * (layer - 1);
    writeFileSync(path.join(fresh, `${path.posix.basename(file, ".dds").toLowerCase()}.png`), png(bc1(dds.subarray(from, from + size(w, h)), w, h), w, h)); count++;
  }
}
// The few pictures packed as BC7 need ImageMagick. Without it, those small passives show a letter instead.
for (const [sheet, names] of Object.entries(sheets)) {
  const tmp = path.join(fresh, "sheet.dds");
  if (!/^skills_\d+_\d+_BC7\.dds\.zst$/.test(sheet)) continue;
  try {
    const dds = unzstd(execFileSync("git", ["-C", pob, "show", `HEAD:src/TreeData/${tree}/${sheet}`], big));
    const h = dds.readUInt32LE(12), w = dds.readUInt32LE(16), layers = dds.readUInt32LE(140), step = (dds.length - 148) / layers, first = Math.ceil(w / 4) * Math.ceil(h / 4) * 16;
    const head = Buffer.from(dds.subarray(0, 148)); head.writeUInt32LE(1, 28); head.writeUInt32LE(1, 140);
    for (const [file, [x, y, cw, ch, layer]] of Object.entries(names)) {
      writeFileSync(tmp, Buffer.concat([head, dds.subarray(148 + step * (layer - 1), 148 + step * (layer - 1) + first)]));
      execFileSync("magick", [tmp, "-crop", `${cw}x${ch}+${x}+${y}`, "+repage", path.join(fresh, `${path.posix.basename(file, ".dds").toLowerCase()}.png`)], { stdio: ["ignore", "ignore", "pipe"], timeout: 10000 }); count++;
    }
    rmSync(tmp);
  } catch (e) { rmSync(tmp, { force: true }); console.log(`Skipped ${sheet}: ${e.code === "ENOENT" ? "ImageMagick is not installed" : String(e.message).split("\n")[0]}`); }
}
rmSync(out, { recursive: true, force: true }); renameSync(fresh, out);
console.log(`${count} passive pictures are ready.`);
