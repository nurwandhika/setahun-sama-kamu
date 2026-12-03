import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptPayload } from '../scripts/lib/envelope.mjs';
import { createChatFixture } from './chat-fixture.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const key = 'synthetic-checks-only-never-use-for-real-content';

async function sandbox(t, fixture = false) {
  const directory = await mkdtemp(path.join(tmpdir(), 'gift-privacy-'));
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir()));
  assert.ok(path.basename(directory).startsWith('gift-privacy-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const folder of ['scripts/lib', 'src', 'public', 'dist/assets']) await mkdir(path.join(directory, folder), { recursive: true });
  for (const file of ['scripts/check-privacy.mjs', 'scripts/lib/envelope.mjs', 'scripts/lib/unlock-policy.mjs', 'scripts/lib/chat-content.mjs', 'scripts/lib/chat.mjs', 'src/chapter-two-data.ts']) {
    await copyFile(path.join(projectRoot, file), path.join(directory, file));
  }
  execFileSync('git', ['init', '--quiet'], { cwd: directory });
  await writeFile(path.join(directory, '.gitignore'), '.private/\ndist/\n');
  const encrypted = await encryptPayload({ version: 1, content: {}, photos: [] }, key, fixture);
  await writeFile(path.join(directory, 'public/gift.bin'), encrypted);
  await writeFile(path.join(directory, 'dist/gift.bin'), encrypted);
  await writeFile(path.join(directory, 'dist/index.html'), '<html><title>Buka hadiah</title></html>');
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'console.log("generic UI");');
  return directory;
}

function run(directory, args = [], ci = true) {
  return spawnSync(process.execPath, ['scripts/check-privacy.mjs', ...args], {
    cwd: directory, env: { ...process.env, CI: ci ? 'true' : '' }, encoding: 'utf8',
  });
}

test('publication guard accepts only the expected encrypted artifact layout', async t => {
  const directory = await sandbox(t);
  assert.equal(run(directory).status, 0);
  await writeFile(path.join(directory, 'dist/assets/leak.webp'), 'synthetic data');
  assert.notEqual(run(directory).status, 0);
});

test('CI rejects local fixture envelopes and any fixture override', async t => {
  const directory = await sandbox(t, true);
  const result = run(directory);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Fixture package cannot be published/);
  assert.notEqual(run(directory, ['--allow-fixtures']).status, 0);
});

test('publication guard rejects plaintext repository media and private staged paths', async t => {
  const directory = await sandbox(t);
  await writeFile(path.join(directory, 'raw.jpg'), 'synthetic only');
  assert.notEqual(run(directory).status, 0);
  await rm(path.join(directory, 'raw.jpg'));
  await mkdir(path.join(directory, '.private'));
  await writeFile(path.join(directory, '.private/private.txt'), 'synthetic only');
  execFileSync('git', ['add', '--force', '.private/private.txt'], { cwd: directory });
  assert.notEqual(run(directory).status, 0);
});

test('publication guard rejects source maps, original URLs, and stale encrypted output', async t => {
  const directory = await sandbox(t);
  await writeFile(path.join(directory, 'dist/assets/app.js'), '//# sourceMappingURL=app.js.map');
  assert.notEqual(run(directory).status, 0);
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'fetch("https://drive.google.com/example")');
  assert.notEqual(run(directory).status, 0);
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'console.log("generic UI");');
  await writeFile(path.join(directory, 'dist/gift.bin'), await encryptPayload({}, key));
  assert.notEqual(run(directory).status, 0);
});

async function writePrivatePolicy(directory, unlock, secret) {
  await mkdir(path.join(directory, '.private'), { recursive: true });
  await writeFile(path.join(directory, '.private/manifest.json'), JSON.stringify({
    version: 1, mode: 'real', content: {}, photos: [], ...(unlock ? { unlock } : {}),
  }));
  await writeFile(path.join(directory, '.private/passphrase.txt'), `${secret}\n`);
}

test('local privacy guard accepts a birthday only with explicit valid private policy', async t => {
  const directory = await sandbox(t);
  await writePrivatePolicy(directory, undefined, '15071997');
  assert.notEqual(run(directory, [], false).status, 0);
  await writePrivatePolicy(directory, { kind: 'birthday', format: 'DDMMYYYY' }, '15071997');
  assert.equal(run(directory, [], false).status, 0);
  await writePrivatePolicy(directory, { kind: 'birthday', format: 'DDMMYYYY' }, '31042004');
  const result = run(directory, [], false);
  assert.notEqual(result.status, 0);
  assert.equal(result.stderr.includes('31042004'), false);
});

test('local privacy guard rejects plaintext birthday variants without blocking standalone years', async t => {
  const directory = await sandbox(t);
  await writePrivatePolicy(directory, { kind: 'birthday', format: 'DDMMYYYY' }, '15071997');
  for (const variant of ['15071997', '1997-07-15', '15/07/1997', '15 Juli 1997', 'July 15, 1997']) {
    await writeFile(path.join(directory, 'dist/assets/app.js'), `console.log(${JSON.stringify(variant)});`);
    const result = run(directory, [], false);
    assert.notEqual(result.status, 0);
    assert.equal(result.stderr.includes(variant), false);
  }
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'const genericYear = 1997;');
  assert.equal(run(directory, [], false).status, 0);
});

test('optional chapter privacy checks reject review evidence and archive names in public files', async t => {
  const directory = await sandbox(t);
  await writePrivatePolicy(directory, undefined, key);
  await mkdir(path.join(directory, '.private/chat'));
  await writeFile(path.join(directory, '.private/manifest.json'), JSON.stringify({
    version: 1, mode: 'real', content: {}, photos: [], chapter2Source: 'chat/review.json',
  }));
  await writeFile(path.join(directory, '.private/chat/review.json'), JSON.stringify({
    version: 1, source: { archiveBasename: 'synthetic-chat-export.zip', senderMap: { 'Person A': 'Person A', 'You': 'Person B' } },
    policy: {}, evidence: [{ text: 'An unpublished evidence sentence.' }], chapter2: createChatFixture(),
  }));
  assert.equal(run(directory, [], false).status, 0);
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'const accidental = "An unpublished evidence sentence.";');
  assert.notEqual(run(directory, [], false).status, 0);
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'console.log("generic UI");');
  await writeFile(path.join(directory, 'src/leak.ts'), 'const source = "synthetic-chat-export.zip";');
  assert.notEqual(run(directory, [], false).status, 0);
  await rm(path.join(directory, 'src/leak.ts'));
  for (const leak of ['const date = "2025-06-14";', 'const data = { phrase : "paper" };',
    'const data = { "phrase": "paper" };', "const data = { phrase: 'paper' };",
    'const data = { counts : [ 3, 3 ] };', 'const data = { answer: [ "blue" ] };']) {
    await writeFile(path.join(directory, 'dist/assets/app.js'), leak);
    assert.notEqual(run(directory, [], false).status, 0);
  }
  await writeFile(path.join(directory, 'dist/assets/app.js'), 'const genericLabels = ["paper", "blue"];');
  assert.equal(run(directory, [], false).status, 0);
});
