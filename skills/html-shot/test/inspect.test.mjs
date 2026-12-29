import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import sharp from "sharp";

const inspect = fileURLToPath(new URL("../inspect.mjs", import.meta.url));
const icons = fileURLToPath(new URL("../icons.mjs", import.meta.url));
const contrast = fileURLToPath(new URL("../check-contrast.mjs", import.meta.url));

function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), "html shot project "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return {
    file: (name) => join(cwd, name),
    run: (script, ...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" }),
  };
}

function png(size, alpha) {
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 12, g: 34, b: 56, alpha } } }).png();
}

test("contrast reads the project's local CSS and rejects unmeasurable pages",
  {skip: process.env.CI !== "true" && !process.env.HTML_SHOT_EXECUTABLE}, t => {
    const {file, run} = project(t);
    writeFileSync(file("share.html"), '<link rel="stylesheet" href="colors.css"><p>Text</p>');
    writeFileSync(file("colors.css"), "p { color: black; background: white }");
    const ok = run(contrast, "share.html");
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /1 text elements/);
    writeFileSync(file("colors.css"), "p { color: #ddd; background: white }");
    const low = run(contrast, "share.html");
    assert.equal(low.status, 1);
    assert.match(low.stderr, /Increase contrast/);
    writeFileSync(file("share.html"), "<img alt='No measurable text'>");
    const empty = run(contrast, "share.html");
    assert.equal(empty.status, 1);
    assert.match(empty.stderr, /NO INPUT/);
  });

test("inspect verifies the decoded pixels, including real transparency and encoded format", async t => {
  const { file, run } = project(t);
  await png(20, 0.5).toFile(file("preview art.png"));
  const pass = run(inspect, "--size", "20x20", "--format", "png", "--opacity", "transparent", "preview art.png");
  assert.equal(pass.status, 0, pass.stderr);
  assert.equal(JSON.parse(pass.stdout).opaque, false);
  for (const [option, value, message] of [
    ["--size", "19x20", /expected 19x20, found 20x20/],
    ["--format", "webp", /expected webp, found png/],
    ["--opacity", "opaque", /expected opaque pixels/],
  ]) {
    const fail = run(inspect, option, value, "preview art.png");
    assert.equal(fail.status, 1);
    assert.match(fail.stderr, message);
  }
});

test("inspect checks real icon outputs and rejects damaged or unsuitable variants", async t => {
  const { file, run } = project(t);
  await png(512, 0.5).toFile(file("master.png"));
  const generated = run(icons, "master.png", ".", "--only", "ico,apple,pwa");
  assert.equal(generated.status, 0, generated.stderr);
  const good = run(inspect, "--icon", "favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png");
  assert.equal(good.status, 0, good.stderr);
  assert.equal(good.stdout.trim().split("\n").length, 4);

  await png(180, 0.5).toFile(file("apple-touch-icon.png"));
  await png(191, 1).toFile(file("icon-192.png"));
  writeFileSync(file("favicon.ico"), Buffer.from([0, 0, 1, 0, 1, 0]));
  const bad = run(inspect, "--icon", "favicon.ico", "apple-touch-icon.png", "icon-192.png");
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stderr, /truncated ICO directory/);
  assert.match(bad.stderr, /Apple touch icons must be fully opaque/);
  assert.match(bad.stderr, /expected a square PNG with size 192/);
});

test("inspect custom ICO sizes exactly, without weakening standard icon validation", async t => {
  const { file, run } = project(t);
  await png(40, 0.5).toFile(file("mark.png"));
  const built = run(icons, "mark.png", ".", "--only", "ico", "--ico-frame", "40=mark.png", "--ico-frame", "20=mark.png");
  assert.equal(built.status, 0, built.stderr);
  assert.equal(run(inspect, "--icon", "favicon.ico").status, 1);
  const good = run(inspect, "--icon", "--ico-sizes", "40,20", "favicon.ico");
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(JSON.parse(good.stdout).frames, [20, 40]);
  for (const sizes of ["20", "20,40,256", "20,20", "0,40", "20,257", "20,", "2e1,40"]) {
    const bad = run(inspect, "--icon", "--ico-sizes", sizes, "favicon.ico");
    assert.equal(bad.status, 1, bad.stdout);
  }
  assert.equal(run(inspect, "--ico-sizes", "20,40", "favicon.ico").status, 1);
  assert.equal(run(inspect, "--icon", "--ico-sizes", "20,40", "mark.png").status, 1);
});

// Windows WPF rejects an 8-bit RGB (PNG color type 2) payload when the
// ICO directory advertises 32 bpp. Verify both PNG-producing ICO paths.
for (const mode of ["explicit", "small"]) {
  test(`PNG ICO ${mode} frames declare and contain matching RGBA pixels`, async t => {
    const { file, run } = project(t);
    await png(256, 1).removeAlpha().toFile(file("opaque.png"));
    await png(256, 0.4).toFile(file("transparent.png"));
    const sources = mode === "explicit"
      ? [[16, "opaque.png"], [32, "transparent.png"], [256, "opaque.png"]]
      : [16, 32, 48, 64, 128, 256].map(size => [size, "opaque.png"]);
    const args = mode === "explicit"
      ? sources.flatMap(([size, src]) => ["--ico-frame", `${size}=${src}`])
      : ["--small", "opaque.png"];
    const result = run(icons, "opaque.png", ".", "--preset", "electron", "--only", "ico", ...args);
    assert.equal(result.status, 0, result.stderr);
    const ico = readFileSync(file("icon.ico"));
    assert.equal(ico.readUInt16LE(4), sources.length);
    for (const [i, [size, src]] of sources.entries()) {
      const p = 6 + i * 16;
      assert.equal(ico[p] || 256, size);
      assert.equal(ico[p + 1] || 256, size);
      assert.equal(ico.readUInt16LE(p + 6), 32);
      const start = ico.readUInt32LE(p + 12);
      const frame = ico.subarray(start, start + ico.readUInt32LE(p + 8));
      assert.equal(frame.toString("ascii", 12, 16), "IHDR");
      assert.deepEqual([frame[24], frame[25]], [8, 6]);
      const meta = await sharp(frame).metadata();
      assert.deepEqual([meta.width, meta.height, meta.channels, meta.hasAlpha], [size, size, 4, true]);
      const actual = await sharp(frame).raw().toBuffer();
      const expected = await sharp(file(src)).resize(size, size).toColourspace("srgb").ensureAlpha().raw().toBuffer();
      assert.deepEqual(actual, expected);
    }
    assert.equal(run(inspect, "--icon", "icon.ico").status, 0);
  });
}

test("inspect rejects a 32bpp ICO directory with an 8-bit RGB PNG payload", async t => {
  const { file, run } = project(t);
  const rgb = await png(16, 1).removeAlpha().toBuffer();
  assert.deepEqual([rgb[24], rgb[25]], [8, 2]);
  const dir = Buffer.alloc(22);
  dir.writeUInt16LE(1, 2); dir.writeUInt16LE(1, 4);
  dir[6] = dir[7] = 16;
  dir.writeUInt16LE(1, 10); dir.writeUInt16LE(32, 12);
  dir.writeUInt32LE(rgb.length, 14); dir.writeUInt32LE(dir.length, 18);
  writeFileSync(file("bad.ico"), Buffer.concat([dir, rgb]));
  const result = run(inspect, "--icon", "--ico-sizes", "16", "bad.ico");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /32bpp ICO.*RGB PNG/);
});

// Decode the actual legacy ICNS RGB planes independently of the writer. A valid
// channel must terminate at exactly size * size pixels, without crossing into
// the next channel, and all bytes must be consumed.
function decodeIcnsRgb(payload, count) {
  const planes = [];
  let pos = 0;
  for (let c = 0; c < 3; c++) {
    const plane = Buffer.alloc(count);
    let out = 0;
    while (out < count) {
      assert.ok(pos < payload.length, "truncated ICNS channel");
      const control = payload[pos++];
      const repeat = control >= 128;
      const len = repeat ? control - 125 : control + 1;
      assert.ok(out + len <= count, "ICNS channel overflow");
      assert.ok(pos + (repeat ? 1 : len) <= payload.length, "truncated ICNS block");
      if (repeat) plane.fill(payload[pos++], out, out + len);
      else { payload.copy(plane, out, pos, pos + len); pos += len; }
      out += len;
    }
    planes.push(plane);
  }
  assert.equal(pos, payload.length, "trailing ICNS RGB bytes");
  return planes;
}

test("ICNS decodes complete legacy channels and every PNG frame", async t => {
  const { file, run } = project(t);
  // One or two non-uniform tail pixels after a long run expose the off-by-one
  // literal length from png2icons 2.0.1. This also tests separate alpha masks.
  const pattern = Buffer.alloc(16 * 16 * 4);
  for (let p = 0; p < 256; p++) pattern.set([48, 80, 112, 255], p * 4);
  pattern[255 * 4] = 200;
  pattern[254 * 4 + 1] = 166;
  pattern[255 * 4 + 1] = 223;
  pattern[255 * 4 + 2] = 11;
  pattern[255 * 4 + 3] = 127;
  await sharp(pattern, { raw: { width: 16, height: 16, channels: 4 } })
    .resize(1024, 1024, { kernel: "nearest" }).png().toFile(file("tail.png"));
  const result = run(icons, "tail.png", ".", "--preset", "electron", "--only", "icns");
  assert.equal(result.status, 0, result.stderr);
  const icns = readFileSync(file("icon.icns"));
  assert.equal(icns.toString("ascii", 0, 4), "icns");
  assert.equal(icns.readUInt32BE(4), icns.length);
  const chunks = new Map();
  for (let pos = 8; pos < icns.length;) {
    assert.ok(pos + 8 <= icns.length, "truncated ICNS chunk header");
    const type = icns.toString("ascii", pos, pos + 4);
    const len = icns.readUInt32BE(pos + 4);
    assert.ok(len >= 8 && pos + len <= icns.length, "invalid ICNS chunk length");
    assert.ok(!chunks.has(type), "duplicate ICNS chunk");
    chunks.set(type, icns.subarray(pos + 8, pos + len));
    pos += len;
  }
  for (const [type, size] of Object.entries({ ic07: 128, ic08: 256, ic09: 512, ic10: 1024, ic11: 32, ic12: 64, ic13: 256, ic14: 512 })) {
    assert.ok(chunks.has(type), `missing ICNS PNG ${type}`);
    const meta = await sharp(chunks.get(type)).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ["png", size, size]);
    const pixels = await sharp(chunks.get(type)).ensureAlpha().raw().toBuffer();
    assert.equal(pixels.length, size * size * 4);
  }
  for (const [size, rgbType, alphaType] of [[16, "is32", "s8mk"], [32, "il32", "l8mk"]]) {
    assert.ok(chunks.has(rgbType) && chunks.has(alphaType));
    const count = size * size;
    const planes = decodeIcnsRgb(chunks.get(rgbType), count);
    const alpha = chunks.get(alphaType);
    assert.equal(alpha.length, count);
    const decoded = Buffer.alloc(count * 4);
    for (let p = 0; p < count; p++) decoded.set([planes[0][p], planes[1][p], planes[2][p], alpha[p]], p * 4);
    const expected = await sharp(file("tail.png")).resize(size, size).toColourspace("srgb").ensureAlpha().raw().toBuffer();
    assert.deepEqual(decoded, expected);
  }
});
