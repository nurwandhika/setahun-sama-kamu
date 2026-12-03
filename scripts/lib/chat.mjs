/** Parse exported text locally. None of these functions read media or make network requests. */
export function decodeChatBytes(bytes) {
  let input = new Uint8Array(bytes);
  let encoding = 'utf-8';
  if (input[0] === 0xff && input[1] === 0xfe) { encoding = 'utf-16le'; input = input.slice(2); }
  else if (input[0] === 0xfe && input[1] === 0xff) { encoding = 'utf-16be'; input = input.slice(2); }
  return new TextDecoder(encoding, { fatal: true }).decode(input).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function header(line) {
  const clean = line.replace(/^[\u200e\u200f\ufeff]+/, '').replace(/[\u00a0\u202f]/g, ' ');
  const match = clean.match(/^\[?(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AP]M)?)\]?\s*(?:-\s*)?(.*)$/i);
  return match && { date: match[1], time: match[2], body: match[3] };
}

function resolveOrder(headers, requested) {
  if (requested === 'MDY' || requested === 'DMY') return requested;
  if (requested !== 'auto') throw new Error('Unsupported chat date order.');
  const evidence = new Set();
  for (const item of headers) {
    const [a, b] = item.date.split(/[/.\-]/).map(Number);
    if (a > 12) evidence.add('DMY');
    if (b > 12) evidence.add('MDY');
  }
  if (evidence.size !== 1) throw new Error('Chat date order is ambiguous or mixed; configure it explicitly.');
  return [...evidence][0];
}

function timestamp(dateText, timeText, order) {
  const [a, b, rawYear] = dateText.split(/[/.\-]/).map(Number);
  const day = order === 'DMY' ? a : b, month = order === 'DMY' ? b : a;
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > monthDays[month - 1]) throw new Error('Invalid chat calendar date.');
  const time = timeText.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?$/i);
  if (!time) throw new Error('Invalid chat time.');
  let hour = Number(time[1]);
  const minute = Number(time[2]), second = Number(time[3] || 0);
  if (minute > 59 || second > 59 || (time[4] ? hour < 1 || hour > 12 : hour > 23)) throw new Error('Invalid chat time.');
  if (time[4]) hour = hour % 12 + (time[4].toUpperCase() === 'PM' ? 12 : 0);
  const pad = number => String(number).padStart(2, '0');
  return { date: `${year}-${pad(month)}-${pad(day)}`, time: `${pad(hour)}:${pad(minute)}:${pad(second)}` };
}

export function exclusionReasons(record, permittedSenders) {
  const reasons = [];
  if (!record.sender) reasons.push('system');
  else if (permittedSenders && !permittedSenders.includes(record.sender)) reasons.push('third-party');
  const text = record.text.replace(/[\u200e\u200f]/g, '');
  if (/(?:<\s*(?:media omitted\s*>|attached:)|\b(?:image|video|audio|sticker|document|gif|contact card) omitted\b|pesan ini dihapus|this message was deleted|missed (?:voice|video) call|^\s*(?:voice|video) call\b)/i.test(text)) reasons.push('omitted-media-or-system');
  if (/^\s*(?:(?:forwarded(?: many times)?|diteruskan)\b|fwd?:)|^\s*>|\[\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},/im.test(text)) reasons.push('forwarded-or-quoted');
  if (/\b(?:rp\.?\s*\d|idr\s*\d|rekening|transfer|duit|uang|bayar|gaji|hutang|utang|cicilan|harga(?:nya)?|kemahal\w*)\b|\b\d+(?:[.,]\d+)*\s*(?:ribu|juta|rb|jt|k)\b|\b\d{3,}\b/i.test(text)) reasons.push('money-or-sensitive-number');
  if (/\b(?:alamat|maps|lokasi|jalan raya|jl\.|nomor rumah|apartemen|hotel|rt\s*\d|rw\s*\d)\b|https?:\/\//i.test(text)) reasons.push('location-or-link');
  if (/\b(?:berantem|marah|benci|putus|ngentot|seks|sex|penis|vagina|bunuh|depresi|trauma|anxiety)\b/i.test(text)) reasons.push('sensitive-topic');
  return reasons;
}

export function parseChat(text, { dateOrder = 'auto', senders } = {}) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const headers = lines.map(header).filter(Boolean);
  if (!headers.length) throw new Error('No supported exported chat entries found.');
  const order = resolveOrder(headers, dateOrder);
  const records = [];
  let current;
  for (let index = 0; index < lines.length; index++) {
    const start = header(lines[index]);
    if (!start) {
      if (current) { current.text += `\n${lines[index]}`; current.endLine = index + 1; }
      else if (lines[index].trim()) records.push({ date: null, time: null, sender: null, text: lines[index], line: index + 1, endLine: index + 1 });
      continue;
    }
    const attribution = start.body.match(/^([^:\n]{1,100}):\s?(.*)$/);
    current = { ...timestamp(start.date, start.time, order), sender: attribution ? attribution[1].trim() : null,
      text: attribution ? attribution[2] : start.body, line: index + 1, endLine: index + 1 };
    records.push(current);
  }
  for (const record of records) {
    record.text = record.text.replace(/\n+$/, '');
    record.excluded = exclusionReasons(record, senders);
  }
  return { dateOrder: order, records, senders: [...new Set(records.map(record => record.sender).filter(Boolean))] };
}

export function normalizePhrase(text) {
  return text.normalize('NFKC').toLocaleLowerCase('id-ID').replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export const TIE_RULE = { absoluteDifferenceAtMost: 2, relativeDifferenceAtMost: 0.20, minimumCombinedHits: 5 };

export function countAliases(records, aliases, senders) {
  if (!Array.isArray(senders) || senders.length !== 2 || new Set(senders).size !== 2) throw new Error('Counts require exactly two distinct attributed senders.');
  return aliases.map(entry => {
    const patterns = [...new Set(entry.aliases.map(normalizePhrase))];
    if (!entry.id || !patterns.length || patterns.some(value => !value)) throw new Error('Reviewed aliases must be nonempty.');
    const counts = Object.fromEntries(senders.map(sender => [sender, 0]));
    const evidence = [];
    for (const record of records) {
      if (record.excluded.length || !senders.includes(record.sender)) continue;
      const normalized = ` ${normalizePhrase(record.text)} `;
      if (patterns.some(pattern => normalized.includes(` ${pattern} `))) {
        counts[record.sender] += 1;
        evidence.push({ line: record.line, date: record.date, speaker: record.sender });
      }
    }
    const [a, b] = senders.map(sender => counts[sender]);
    const difference = Math.abs(a - b), maximum = Math.max(a, b);
    const tie = difference <= TIE_RULE.absoluteDifferenceAtMost || difference / maximum <= TIE_RULE.relativeDifferenceAtMost;
    return { id: entry.id, aliases: [...entry.aliases], counts, combined: a + b, eligible: a + b >= TIE_RULE.minimumCombinedHits,
      answer: tie ? 'tie' : senders[a > b ? 0 : 1], evidence };
  });
}
