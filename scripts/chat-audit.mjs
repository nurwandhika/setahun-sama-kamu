import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countAliases, decodeChatBytes, parseChat, TIE_RULE } from './lib/chat.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = path.join(root, '.private', 'chat');

async function main() {
  const review = JSON.parse(await readFile(path.join(directory, 'review.json'), 'utf8'));
  const bytes = await readFile(path.join(directory, 'export.txt'));
  const senderNames = Object.keys(review.source.senderMap);
  const parsed = parseChat(decodeChatBytes(bytes), { dateOrder: review.source.dateOrder, senders: senderNames });
  if (parsed.senders.some(sender => !senderNames.includes(sender)) || senderNames.length !== 2) {
    throw new Error('Export attribution no longer matches the two reviewed senders.');
  }
  const counts = countAliases(parsed.records, review.policy.aliasMap, senderNames);
  const audit = { version: 1, parserVersion: 1, sourceSha256: createHash('sha256').update(bytes).digest('hex'),
    rule: TIE_RULE, records: parsed.records.length, eligibleRecords: parsed.records.filter(record => !record.excluded.length).length,
    firstDate: parsed.records.find(record => record.date)?.date, lastDate: parsed.records.findLast(record => record.date)?.date,
    counts };
  await writeFile(path.join(directory, 'counts-audit.json'), `${JSON.stringify(audit, null, 2)}\n`, { mode: 0o600 });
  console.log('Private chat counts reproduced. Results remain in the ignored review directory.');
}

main().catch(() => {
  console.error('Private chat audit failed. Check the ignored export and review configuration. No chat values were logged.');
  process.exitCode = 1;
});
