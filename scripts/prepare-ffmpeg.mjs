// Copies the FFmpeg WebAssembly core into /public so the app serves it itself.
// The .wasm is gzipped (33 MB -> ~11 MB) and unpacked in the browser, which keeps
// it below the per-file limit of hosts such as Cloudflare Pages.
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ffmpeg');
const require = createRequire(import.meta.url);
const esm = join(dirname(require.resolve('@ffmpeg/core')), '..', 'esm');

const newer = async (src, dest) => {
  try {
    return (await stat(dest)).mtimeMs < (await stat(src)).mtimeMs;
  } catch {
    return true;
  }
};

await mkdir(out, { recursive: true });
await copyFile(join(esm, 'ffmpeg-core.js'), join(out, 'ffmpeg-core.js'));
const wasm = join(esm, 'ffmpeg-core.wasm');
const packed = join(out, 'ffmpeg-core.wasm.bin');
if (await newer(wasm, packed)) {
  await pipeline(createReadStream(wasm), createGzip({ level: 9 }), createWriteStream(packed));
}
console.log(`FFmpeg core ready (${((await stat(packed)).size / 1e6).toFixed(1)} MB)`);
