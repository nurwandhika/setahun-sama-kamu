import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import heicConvert from 'heic-convert';
import { encryptPayload, decryptPayload } from './lib/envelope.mjs';
import { readUnlockSecret, unlockKind, validateUnlockSecret } from './lib/unlock-policy.mjs';
import { sanitizeChapterTwo } from './lib/chat-content.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const privateDir = path.join(root, '.private');
const manifestPath = path.join(privateDir, 'manifest.json');
const passphrasePath = path.join(privateDir, 'passphrase.txt');
const outputPath = path.join(root, 'public', 'gift.bin');

function contained(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
}

function validateManifest(manifest) {
  if (manifest.version !== 1 || !['real', 'fixture'].includes(manifest.mode) ||
      !manifest.content || typeof manifest.content !== 'object' || Array.isArray(manifest.content) ||
      !Array.isArray(manifest.photos) || manifest.photos.length !== 7) {
    throw new Error('Private manifest must be version 1 with a declared mode, content, and seven photos.');
  }
  for (const key of ['title', 'recipient', 'closing']) {
    if (typeof manifest.content[key] !== 'string' || !manifest.content[key].trim()) {
      throw new Error('Private content is missing a required text field.');
    }
  }
  if (!Number.isInteger(manifest.content.age) || manifest.content.age < 1 || manifest.content.age > 120) {
    throw new Error('Private content requires a valid age.');
  }
  if (!Array.isArray(manifest.content.chapters) || manifest.content.chapters.length !== 3 ||
      !manifest.content.chapters.every(chapter => typeof chapter === 'string' && chapter.trim().length > 0)) {
    throw new Error('Private content requires exactly three nonempty chapter headings.');
  }
  for (const photo of manifest.photos) {
    if (!photo || typeof photo.source !== 'string' || typeof photo.alt !== 'string' || !photo.alt.trim()) {
      throw new Error('Each private photo needs a source and descriptive alt text.');
    }
    for (const field of ['caption', 'dateLabel']) {
      if (photo[field] !== undefined && typeof photo[field] !== 'string') throw new Error('Invalid photo label.');
    }
    if (photo.focalPoint !== undefined &&
        (!Array.isArray(photo.focalPoint) || photo.focalPoint.length !== 2 ||
         !photo.focalPoint.every(value => Number.isFinite(value) && value >= 0 && value <= 100))) {
      throw new Error('Focal points must contain two percentages between 0 and 100.');
    }
  }
}

async function optimizePhoto(original) {
  let decoded = original;
  try {
    await sharp(original).metadata();
    // A decoder may recognize HEIC metadata without supporting its pixels.
    await sharp(original).resize(1, 1).toBuffer();
  } catch {
    decoded = Buffer.from(await heicConvert({ buffer: original, format: 'JPEG', quality: 0.95 }));
  }
  const bytes = await sharp(decoded, { failOn: 'error', limitInputPixels: 100_000_000 })
    .rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 5 }).toBuffer();
  const metadata = await sharp(bytes).metadata();
  if (metadata.format !== 'webp' || !metadata.width || !metadata.height ||
      metadata.width > 1600 || metadata.height > 1600 ||
      metadata.exif || metadata.iptc || metadata.xmp || metadata.icc || metadata.orientation) {
    throw new Error('An optimized photo failed the format, size, or metadata check.');
  }
  await sharp(bytes).raw().toBuffer();
  return bytes;
}

async function main() {
  const protectedPaths = ['.private/originals/check.jpg', '.private/optimized/check.webp',
    '.private/manifest.json', '.private/passphrase.txt', '.private/qa/check.png'];
  for (const file of protectedPaths) {
    execFileSync('git', ['check-ignore', '--quiet', '--no-index', file], { cwd: root, stdio: 'ignore' });
  }
  const trackedPrivate = execFileSync('git', ['ls-files', '--', '.private'], { cwd: root, encoding: 'utf8' });
  if (trackedPrivate.trim()) throw new Error('Private files are tracked; packaging refused.');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  validateManifest(manifest);
  const kind = unlockKind(manifest.unlock);
  const canonicalPrivateDir = await realpath(privateDir);
  let chapter2;
  if (manifest.chapter2Source !== undefined) {
    if (typeof manifest.chapter2Source !== 'string' || !manifest.chapter2Source.trim()) throw new Error('Invalid private chapter source.');
    const reviewPath = await realpath(path.resolve(privateDir, manifest.chapter2Source));
    if (!contained(canonicalPrivateDir, reviewPath)) throw new Error('Chapter source must remain inside the ignored private directory.');
    const review = JSON.parse(await readFile(reviewPath, 'utf8'));
    if (review.version !== 1) throw new Error('Invalid private chapter review version.');
    chapter2 = sanitizeChapterTwo(review.chapter2);
  }
  if (!existsSync(passphrasePath)) {
    if (kind === 'birthday') throw new Error('Birthday unlock requires an existing local secret file.');
    await writeFile(passphrasePath, `${randomBytes(32).toString('base64url')}\n`, { mode: 0o600, flag: 'wx' });
  }
  if (!contained(canonicalPrivateDir, await realpath(passphrasePath))) throw new Error('Invalid passphrase file location.');
  const passphrase = readUnlockSecret(await readFile(passphrasePath, 'utf8'));
  validateUnlockSecret(passphrase, manifest.unlock);
  const sources = [];
  for (const photo of manifest.photos) {
    const source = await realpath(path.resolve(privateDir, photo.source));
    if (!contained(canonicalPrivateDir, source)) throw new Error('Photo sources must remain inside the ignored private directory.');
    sources.push(source);
  }
  if (new Set(sources.map(value => process.platform === 'win32' ? value.toLowerCase() : value)).size !== 7) {
    throw new Error('Select seven distinct original photos.');
  }
  await mkdir(path.join(privateDir, 'optimized'), { recursive: true });
  const photos = [];
  for (let index = 0; index < manifest.photos.length; index++) {
    const photo = manifest.photos[index];
    const bytes = await optimizePhoto(await readFile(sources[index]));
    await writeFile(path.join(privateDir, 'optimized', `${String(index + 1).padStart(2, '0')}.webp`), bytes, { mode: 0o600 });
    photos.push({ mime: 'image/webp', data: bytes.toString('base64'), alt: photo.alt,
      ...(photo.caption !== undefined ? { caption: photo.caption } : {}),
      ...(photo.dateLabel !== undefined ? { dateLabel: photo.dateLabel } : {}),
      ...(photo.focalPoint !== undefined ? { focalPoint: photo.focalPoint } : {}) });
  }
  const payload = { version: 1, content: manifest.content, photos, ...(chapter2 ? { chapter2 } : {}) };
  const encrypted = await encryptPayload(payload, passphrase, manifest.mode === 'fixture');
  if (encrypted.byteLength > 12 * 1024 * 1024) throw new Error('Encrypted package exceeds the mobile size budget.');
  const roundtrip = await decryptPayload(encrypted, passphrase);
  if (JSON.stringify(roundtrip) !== JSON.stringify(payload)) throw new Error('Encryption verification failed.');
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, encrypted);
  console.log(`Encrypted package ready: seven verified WebP images; ${(encrypted.byteLength / 1024 / 1024).toFixed(2)} MiB.`);
  if (manifest.mode === 'fixture') console.log('LOCAL FIXTURE MODE: publication checks will reject this package.');
  console.log('Passphrase remains in the ignored local private directory.');
}

main().catch(() => {
  // Decoder and filesystem errors may contain sensitive filenames: never echo them.
  console.error('Private packaging failed. Check the local manifest, ignored source files, image formats, and passphrase file. No private values were logged.');
  process.exitCode = 1;
});
