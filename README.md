# Encrypted gift

A small mobile-first photo gift built with Vite and TypeScript. The public page is a generic unlock screen. Personal text and seven optimized photos are packaged locally into one encrypted file. The browser unlocks that file using Web Crypto and keeps decrypted media in memory.

## Local commands

Use Node.js 22.18 or newer; the validator tests use native TypeScript support. From the project directory:

```sh
npm ci
npm run package:private
npm test
npm run build
npm run check:privacy
npm run preview -- --host 127.0.0.1
```

The preview URL includes the project base configured in [vite.config.ts](./vite.config.ts). During development, run `npm run dev`. Run browser checks with `npx playwright install chromium` followed by `npm run test:e2e`; real-photo QA output must stay inside the ignored private directory. Do not save real photos or unlocked text in public test snapshots.

The browser suite defaults to ephemeral generic fixtures intercepted in memory. It does not replace the packaged gift. To test the real encrypted package privately in PowerShell:

```powershell
$env:GIFT_E2E_REAL = '1'
npm run test:e2e
Remove-Item Env:GIFT_E2E_REAL
```

For a deployed-site check, also set `GIFT_E2E_URL` to the verified live URL including its trailing slash. Each test starts a clean, signed-out browser context. Screenshots, videos, and traces are disabled. The suite uses Chromium touch emulation at 390×844, 360×640, and 320×568 plus desktop; an actual iPhone Safari check remains a separate device check.

## Private content updates

Keep originals in `.private/originals/`, an editable manifest at `.private/manifest.json`, and all private QA files in `.private/qa/`. These paths, optimized plaintext images, and the passphrase are ignored before packaging. Originals are read without modification. Never force-add ignored private files to Git.

The manifest has this schema. Replace the illustrative values locally; no actual recipient details belong in this repository.

```json
{
  "version": 1,
  "mode": "real",
  "content": {
    "title": "Private cover heading",
    "recipient": "Private recipient",
    "age": 20,
    "closing": "Private closing message",
    "chapters": ["First chapter", "Middle chapter", "Final chapter"]
  },
  "photos": [
    {
      "source": "originals/local-original.ext",
      "alt": "A description verified from this photograph",
      "caption": "Optional supplied caption",
      "dateLabel": "Optional verified date",
      "focalPoint": [50, 50]
    }
  ]
}
```

Provide exactly seven distinct photo entries in reveal order: two for the first chapter, three for the middle chapter, one for the final chapter, and a closing favorite. The required `content.chapters` array holds three private chapter headings in that same sequence. Source paths resolve relative to `.private/` and cannot escape it. Focal points are horizontal and vertical percentages. Omit unverified captions and dates.

The first chapter uses the 4×4 route puzzle. The middle chapter has three separate tap-to-swap photo rounds, each followed by its whole-photo reveal. The final chapter asks the player to fit three missing pieces into the sixth photo before the closing favorite. Every game supports hints, reset, and skipping; photo puzzles also offer an explicit whole-photo reference. Photo proportions are preserved. The album offers replay and remains directly accessible after completion. Version 2 progress migrates valid version 1 progress without storing content or the unlock value. Route rules and photo rules live separately in [game.ts](./src/game.ts) and [photo-game.ts](./src/photo-game.ts).

Run `npm run package:private` after editing the manifest or selection. It converts supported originals, including HEIC through a decoder fallback, applies orientation, limits the longest edge to 1600 pixels, strips metadata, and verifies that every WebP decodes. Optimized plaintext copies stay in `.private/optimized/`; only `public/gift.bin` enters the build. Packaging never sends photos to an external service.

By default, the first packaging run writes a random 256-bit base64url passphrase to `.private/passphrase.txt`. Omit the optional manifest `unlock` field, or set it to `{"kind":"generated"}`, to retain this mode. Later runs reuse that passphrase with a fresh salt and IV.

The current recipient-facing form is configured for birthday entry. The packaging utility retains generated-secret support; using that alternative for a future gift also requires changing the form's date-specific instructions and validation.

Birthday unlock is an explicit alternative: add `"unlock": {"kind":"birthday","format":"DDMMYYYY"}` at the top level of the ignored private manifest, then put the intended date in the ignored `.private/passphrase.txt` as exactly eight digits with no spaces or separators. A single terminal newline is allowed. The date must be valid in the calendar, including leap-year rules. Birthday mode requires this existing local file and never generates a replacement or falls back to a random key. The configuration is not copied into public metadata or into the gift's content fields.

A birthday has low entropy and is often known or easy to guess. A person who downloads the encrypted file can try dates offline; birthday unlock does not provide strong password protection. AES-GCM, PBKDF2, and fresh random salt and IV remain unchanged, but they cannot make a predictable date secret strong.

Read the local secret privately and share it separately from the site URL. Do not paste it into source, URLs, CI secrets, screenshots, or build logs. Anyone with both the link and unlock secret can open the gift. Reloading requires unlocking again; only versioned, non-sensitive progress is persisted.

## Encryption format

`public/gift.bin` starts with a 37-byte authenticated header: ASCII `GIFTv001` (8 bytes), a mode byte (`0` for real content, `1` for local fixtures), a random 16-byte salt, and a random 12-byte IV. The remaining bytes are AES-256-GCM ciphertext including the 16-byte authentication tag. The whole header is authenticated as additional data. PBKDF2-HMAC-SHA-256 derives the encryption key with 600,000 iterations. Password bytes are UTF-8 without normalization.

The encrypted UTF-8 JSON contains `version`, `content`, and `photos`. Each photo contains a WebP MIME type, base64 `data`, alt text, and optional caption, date label, or focal point. Original paths and filenames are omitted from the payload. Node and browser use standard Web Crypto APIs; no custom cryptographic primitive is implemented.

## Privacy checks and publication

`npm run check:privacy` checks current public source and the exact `dist/` directory, verifies ignored private paths, rejects plaintext media, source maps, private paths, unexpected build artifacts, and local fixture packages, and confirms the built encrypted package matches its source. Locally, it also scans public text and filenames against the private manifest and unlock secret without printing their values. Birthday mode additionally checks common full-date numeric, Indonesian, and English variants; it does not block a standalone day, month, or year. Short birthday secrets are accepted only with the explicit private birthday configuration. Local checks require those private files; CI verifies the already reviewed public inputs without needing private content or keys.

Before the first commit or any content update, run the build and privacy checks, stage only reviewed public files, then run:

```sh
npm run check:privacy -- --staged
```

Local fixture development must explicitly set the private manifest's `mode` to `fixture`. For local checks only, use `npm run check:privacy -- --allow-fixtures`. CI refuses this override and rejects fixture payloads. Do not relabel fixtures as real content.

The [deployment workflow](./.github/workflows/deploy.yml) runs only on manual dispatch. It installs from the lockfile, tests, builds, validates, uploads only `dist/`, and deploys through GitHub's official Pages actions. It needs no original photos, Drive access, passphrase, or private manifest. GitHub Pages must be configured to use GitHub Actions, and [vite.config.ts](./vite.config.ts) must match the repository's Pages path. Verify the authenticated account and repository visibility before creation; a public repository requires the owner's explicit approval. Do not overwrite an existing repository.

After deployment, a separate job checks the public URL without authentication and compares HTML, JavaScript, CSS, and encrypted-package hashes against the build using [verify-pages.mjs](./scripts/verify-pages.mjs). It then exercises the deployed UI with fictional encrypted fixtures on phone and desktop. This job explicitly disables real-content test mode: it never receives the private unlock value or chat export. Real-content browser verification remains a separate owner-local check.

The Pages URL may be public even for a private repository. Check the deployed page while signed out, confirm the generic lock screen and wrong-password handling, then privately verify the real unlock and all photos. Test narrow mobile, desktop, keyboard, touch, refresh/resume, reduced motion, and album navigation. Simulated mobile tests do not replace a quick check in an actual phone browser.

## Optional second chapter

The second chapter is an illustrated drawer with five independent single-player activities: word-chip assembly, phrase sorting, a branching paper television, a turn-based packing board, and a matching scrapbook. The final note opens even after skipping or mismatching the archive. Every activity can be replayed from the drawer. The 4×4 packing board has a breadth-first solver; hints use the current arrangement rather than a prerecorded answer. Its shortest solution is eight moves.

The existing first chapter stays intact. Its unlocked pages show **Buka Chapter 2** only when the decrypted payload contains a valid second chapter. Chapter 1 progress uses its existing storage key; the drawer stores only indices, positions and flags under `gift-arcade-v1`. `gift-view-v1` remembers which chapter to reopen after unlocking. No messages, names, dates, counts, or answers are written to browser storage. Both chapters share the encrypted package and the existing unlock; there is no plaintext preview route.

Private review inputs stay in the ignored `.private/chat/` directory. Read only the exported text entry from an authorized local archive, not its media. Keep that extract at `.private/chat/export.txt`. The editable `.private/chat/review.json` contains minimal source evidence, attribution, the reviewed alias map, reproducible counts, and the player-facing `chapter2` object. Add `"chapter2Source": "chat/review.json"` to `.private/manifest.json` to include it. Omit the property to package Chapter 1 alone. The packer resolves the path inside the private directory and whitelists only gameplay fields: full chat, provenance and audit metadata never enter the encrypted payload.

To verify editorial counts and preview the draft:

```sh
node scripts/chat-audit.mjs
npm run package:private
npm test
npm run build
npm run check:privacy
npm run preview -- --port 4173
```

Open the local server at the configured project subpath, unlock, and choose **Buka Chapter 2**. Public browser fixtures are explicitly fictional and generated in memory. The second-chapter E2E suite refuses non-local URLs by default. Run its focused checks with:

```sh
npm run test:e2e -- tests/e2e/chapter-two.spec.ts
```

For real-content checks, use the private runtime environment flag shown above. After an approved release, live verification additionally requires `GIFT_E2E_ALLOW_REMOTE=1` and `GIFT_E2E_URL` set to the verified Pages URL. Screenshots, traces and videos remain disabled for automated runs; any separate private visual QA belongs under `.private/qa/`.

Chapter 2 was developed on `feat/chapter-two-chat-arcade`. Future changes to private material should be reviewed before release. Once approved, the release sequence for a reviewed feature branch is:

```sh
git switch main
git merge --ff-only feat/chapter-two-chat-arcade
npm test
npm run build
npm run check:privacy
git push origin main
```

Then manually dispatch the **Deploy encrypted gift** workflow on `main` in GitHub Actions. A non-fast-forward merge must be reviewed and validated before release; do not force-push. The workflow remains manual-only and uploads only the validated build directory.
