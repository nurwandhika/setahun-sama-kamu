import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultDist = fileURLToPath(new URL('../dist/', import.meta.url));
class VerificationError extends Error {}
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

async function artifactFiles(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new VerificationError('Unexpected publish directory structure.');
    if (entry.isDirectory()) files.push(...await artifactFiles(path.join(directory, entry.name), relative));
    else if (entry.isFile()) files.push(relative);
    else throw new VerificationError('Unexpected publish directory entry.');
  }
  return files;
}

/** Read public deployment artifacts only; no unlock key or private files are used. */
export async function verifyPages({
  deployedUrl,
  distDir = defaultDist,
  fetcher = fetch,
  wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  log = message => console.log(message),
  attempts = 4,
  timeoutMs = 15_000,
  deadlineMs = 180_000,
} = {}) {
  let base;
  try { base = new URL(deployedUrl); } catch { throw new VerificationError('Missing or invalid deployed URL.'); }
  if (base.protocol !== 'https:' || !/^[a-z0-9-]+\.github\.io$/i.test(base.hostname)
    || base.username || base.password || base.port || base.search || base.hash) {
    throw new VerificationError('Verification requires a public HTTPS Pages URL.');
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const files = (await artifactFiles(distDir)).sort();
  if (!files.includes('index.html') || !files.includes('gift.bin')
    || !files.some(file => /^assets\/[^/]+\.js$/.test(file))
    || !files.some(file => /^assets\/[^/]+\.css$/.test(file))
    || files.some(file => file !== 'index.html' && file !== 'gift.bin' && !/^assets\/[^/]+\.(?:js|css)$/.test(file))) {
    throw new VerificationError('Unexpected publish artifact structure.');
  }
  const expected = new Map(await Promise.all(files.map(async file => [file, await readFile(path.join(distDir, file))])));
  if (!/<title>\s*Buka hadiah\s*<\/title>/i.test(expected.get('index.html').toString('utf8'))) {
    throw new VerificationError('The public document title must stay generic.');
  }
  const deadline = Date.now() + deadlineMs;
  for (const file of ['index.html', ...files.filter(file => file !== 'index.html')]) {
    const original = expected.get(file);
    let verified = false;
    let status = 'request failed';
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new VerificationError('Verification exceeded its bounded deadline.');
      try {
        const response = await fetcher(file === 'index.html' ? base : new URL(file, base), {
          credentials: 'omit', redirect: 'error', cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
          signal: AbortSignal.timeout(Math.max(1, Math.min(timeoutMs, remaining))),
        });
        if (response.status !== 200) {
          status = `HTTP ${response.status}`;
          await response.body?.cancel();
        } else {
          const chunks = [];
          let length = 0;
          for await (const chunk of response.body) {
            length += chunk.length;
            if (length > original.length) throw new VerificationError('Content size mismatch.');
            chunks.push(chunk);
          }
          const downloaded = Buffer.concat(chunks);
          if (digest(downloaded) !== digest(original)) status = 'content hash mismatch';
          else if (file === 'index.html' && !/<title>\s*Buka hadiah\s*<\/title>/i.test(downloaded.toString('utf8'))) status = 'non-generic document title';
          else {
            log(`Verified ${file}: HTTP 200, SHA-256 match.`);
            verified = true;
            break;
          }
        }
      } catch (error) {
        status = error instanceof VerificationError ? 'content size mismatch' : 'request failed';
      }
      if (attempt < attempts) {
        log(`Retrying ${file}: ${status}, attempt ${attempt + 1}/${attempts}.`);
        await wait(Math.min(attempt * 2_000, Math.max(0, deadline - Date.now())));
      }
    }
    if (!verified) throw new VerificationError(`${file}: ${status}.`);
  }
  log('Pages verification passed: generic HTML, JavaScript, CSS, and encrypted package match the build.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  verifyPages({ deployedUrl: process.env.DEPLOYED_URL }).catch(error => {
    console.error(`Pages verification FAILED: ${error instanceof VerificationError ? error.message : 'Unable to complete public artifact verification.'}`);
    process.exitCode = 1;
  });
}
