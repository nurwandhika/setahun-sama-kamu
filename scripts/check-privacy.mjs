import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectEnvelope } from './lib/envelope.mjs';
import { readUnlockSecret, unlockKind, unlockSecretNeedles } from './lib/unlock-policy.mjs';
import { canonicalChatFields, chapterPrivacyNeedles, sanitizeChapterTwo } from './lib/chat-content.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = new Set(process.argv.slice(2));
const allowFixtures = args.has('--allow-fixtures');
const staged = args.has('--staged');
const privateDir = path.join(root, '.private');
const forbiddenMedia = /\.(?:jpe?g|png|webp|heic|heif|avif|gif|bmp|tiff?|svg|ico|mp[34]|m4[av]|wav|ogg|aac|flac|mov|webm|pdf|zip|7z|tar|gz)$/i;
const forbiddenPath = /(?:^|\/)(?:\.private|private|originals|optimized|qa|screenshots?|test-results|playwright-report|coverage)(?:\/|$)|(?:^|\/)(?:\.env(?:\.|$)|[^/]*passphrase[^/]*|[^/]*manifest\.private[^/]*|[^/]*\.map$)/i;

function fail(message) { throw new Error(message); }
function git(args, binary = false) {
  return execFileSync('git', args, { cwd: root, encoding: binary ? undefined : 'utf8', maxBuffer: 30 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

async function walk(directory, prefix = '') {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) fail('Publish directory contains a symbolic link.');
    if (entry.isDirectory()) output.push(...await walk(path.join(directory, entry.name), relative));
    else if (entry.isFile()) output.push(relative);
    else fail('Unexpected publish directory entry.');
  }
  return output;
}

function collectText(value, output) {
  if (typeof value === 'string' && value.trim().length >= 4) output.add(value.toLowerCase());
  else if (Array.isArray(value)) value.forEach(item => collectText(item, output));
  else if (value && typeof value === 'object') Object.values(value).forEach(item => collectText(item, output));
}

async function getSensitiveNeedles() {
  const needles = new Set();
  let unlockConfig;
  const manifestPath = path.join(privateDir, 'manifest.json');
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    if (manifest.version !== 1 || !manifest.content || !Array.isArray(manifest.photos)) fail('Invalid local privacy manifest.');
    unlockConfig = manifest.unlock;
    unlockKind(unlockConfig);
    collectText(manifest.content, needles);
    if (manifest.chapter2Source !== undefined) {
      if (typeof manifest.chapter2Source !== 'string' || !manifest.chapter2Source.trim()) fail('Invalid private chapter source.');
      const reviewPath = await realpath(path.resolve(privateDir, manifest.chapter2Source));
      const relative = path.relative(await realpath(privateDir), reviewPath);
      if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) fail('Private chapter source escapes the ignored directory.');
      const review = JSON.parse(await readFile(reviewPath, 'utf8'));
      if (review.version !== 1) fail('Invalid private chapter review version.');
      sanitizeChapterTwo(review.chapter2);
      for (const needle of chapterPrivacyNeedles(review)) needles.add(needle);
    }
    for (const photo of manifest.photos) {
      collectText(photo.alt, needles);
      collectText(photo.caption, needles);
      collectText(photo.dateLabel, needles);
      if (typeof photo.source !== 'string') fail('Invalid local photo source entry.');
      const basename = path.basename(photo.source.replaceAll('\\', '/'));
      if (basename.length >= 4) needles.add(basename.toLowerCase());
    }
    if (manifest.mode === 'fixture' && !allowFixtures) fail('Local fixture manifest cannot pass publication checks.');
  } else if (process.env.CI !== 'true') {
    fail('Local publication checks require the ignored private manifest.');
  }
  const passwordFile = path.join(privateDir, 'passphrase.txt');
  if (existsSync(passwordFile)) {
    const password = readUnlockSecret(await readFile(passwordFile, 'utf8'));
    for (const needle of unlockSecretNeedles(password, unlockConfig)) needles.add(needle);
  } else if (process.env.CI !== 'true') {
    fail('Local publication checks require the ignored passphrase file.');
  }
  return [...needles];
}

function checkText(bytes, needles, published = false) {
  if (bytes.includes(0)) fail('Unexpected binary data in public text.');
  const text = bytes.toString('utf8');
  const lower = text.toLowerCase();
  const privateFields = new Set(canonicalChatFields(text));
  if (needles.some(needle => lower.includes(needle) || privateFields.has(needle))) fail('Private text or a source filename was found in public content.');
  if (published && /(?:drive\.google\.com|googleusercontent\.com|sourceMappingURL\s*=)/i.test(text)) {
    fail('Publish directory contains an original-media URL or source map reference.');
  }
  if (published && /data:(?:image|audio|video)\/[a-z0-9.+-]+;base64,[a-z0-9+/=]{80}/i.test(text)) {
    fail('Publish directory contains embedded plaintext media.');
  }
}

function checkEnvelope(bytes) {
  const envelope = inspectEnvelope(bytes);
  if (envelope.fixture && !allowFixtures) fail('Fixture package cannot be published.');
}

async function checkRepository(needles) {
  const files = git(staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] :
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
  if (staged && !files.length) fail('No staged files were available for the staged privacy check.');
  const allTracked = git(['ls-files', '-z']).split('\0').filter(Boolean);
  if ([...files, ...allTracked].some(file => forbiddenPath.test(file))) fail('A forbidden private path is included in public or staged source.');
  for (const file of new Set(files)) {
    if (forbiddenMedia.test(file)) fail('Plaintext media is included in public or staged source.');
    if (file.endsWith('.bin') && file !== 'public/gift.bin') fail('Unexpected binary payload in public source.');
    const bytes = staged ? git(['show', `:${file}`], true) : await readFile(path.join(root, file));
    if (file === 'public/gift.bin') checkEnvelope(bytes);
    else checkText(bytes, needles);
    if (needles.some(needle => file.toLowerCase().includes(needle))) fail('A private source filename is included in public source.');
  }
  const publicFiles = await walk(path.join(root, 'public'));
  if (publicFiles.length !== 1 || publicFiles[0] !== 'gift.bin') fail('Public assets must contain only the encrypted package.');
}

async function checkDist(needles) {
  const directory = path.join(root, 'dist');
  const files = await walk(directory);
  if (!files.includes('index.html') || !files.includes('gift.bin') || !files.some(file => /^assets\/[^/]+\.js$/.test(file))) {
    fail('Publish directory is missing a required artifact.');
  }
  for (const file of files) {
    if (file !== 'index.html' && file !== 'gift.bin' && !/^assets\/[^/]+\.(?:js|css)$/.test(file)) {
      fail('Publish directory contains an unexpected artifact.');
    }
    if (forbiddenPath.test(file) || forbiddenMedia.test(file)) fail('Publish directory contains a forbidden path or plaintext media.');
    const fullPath = path.join(directory, file);
    if ((await lstat(fullPath)).isSymbolicLink()) fail('Publish directory contains a symbolic link.');
    const bytes = await readFile(fullPath);
    if (file === 'gift.bin') {
      checkEnvelope(bytes);
      const sourceBytes = await readFile(path.join(root, 'public', 'gift.bin'));
      if (!bytes.equals(sourceBytes)) fail('Built package differs from the verified encrypted public package.');
    } else checkText(bytes, needles, true);
  }
  const html = await readFile(path.join(directory, 'index.html'), 'utf8');
  if (!/<title>\s*Buka hadiah\s*<\/title>/i.test(html)) fail('Public document title must stay generic.');
}

async function main() {
  if ([...args].some(arg => !['--allow-fixtures', '--staged'].includes(arg))) fail('Unknown privacy-check option.');
  if (process.env.CI === 'true' && allowFixtures) fail('CI cannot allow fixture publication.');
  for (const file of ['.private/originals/check.jpg', '.private/optimized/check.webp',
    '.private/manifest.json', '.private/passphrase.txt', '.private/qa/check.png']) {
    execFileSync('git', ['check-ignore', '--quiet', '--no-index', file], { cwd: root, stdio: 'ignore' });
  }
  const needles = await getSensitiveNeedles();
  await checkRepository(needles);
  await checkDist(needles);
  console.log(`Privacy check passed: ${staged ? 'staged source' : 'public source'} and exact publish directory; ${allowFixtures ? 'LOCAL fixtures allowed' : 'real encrypted package required'}.`);
}

main().catch(error => {
  // Expected checks use generic messages; raw filesystem/git errors can expose private paths.
  const message = error instanceof Error && error.constructor === Error && !('code' in error) ? error.message : 'Unable to complete every privacy check.';
  console.error(`Privacy check FAILED: ${message}`);
  process.exitCode = 1;
});
